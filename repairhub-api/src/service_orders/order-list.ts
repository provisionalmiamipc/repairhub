import { ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { searchPattern } from '../common/list-query';
import { ModelQuery, OrderListQuery } from './dto/order-list-query';
import { ServiceOrder } from './entities/service_order.entity';

export interface Viewer {
  employee_type?: string;
  type?: string;
  role?: string;
  employeeId?: number;
  id?: number;
  sub?: number;
  isCenterAdmin?: boolean;
}

// DISTINCT ON keeps each join to one row per order, including timestamp ties.
const latest = (table: 'repair_status' | 'service_order_warranties') =>
  `SELECT DISTINCT ON ("serviceOrderId") id FROM ${table}
   ORDER BY "serviceOrderId", "createdAt" DESC, id DESC`;
const statusLabel = "COALESCE(NULLIF(rs.status, ''), 'No status')";

function visibleOrders(repository: Repository<ServiceOrder>, user: Viewer) {
  const base = repository.createQueryBuilder('so');
  if (
    (user.employee_type || user.type || user.role) === 'Expert' &&
    !user.isCenterAdmin
  ) {
    const employeeId = user.employeeId || user.sub || user.id;
    if (!employeeId) throw new ForbiddenException();
    base.andWhere(
      '(so.createdById = :employeeId OR so.assignedTechId = :employeeId)',
      { employeeId },
    );
  }

  return base;
}

export async function suggestModels(
  repository: Repository<ServiceOrder>,
  query: ModelQuery,
  user: Viewer,
) {
  const { deviceId, deviceBrandId, excludeId, search } = query;
  const rows = visibleOrders(repository, user)
    .andWhere('so.deviceId = :deviceId AND so.deviceBrandId = :deviceBrandId', {
      deviceId,
      deviceBrandId,
    })
    .andWhere("trim(so.model) <> ''");
  if (excludeId) rows.andWhere('so.id <> :excludeId', { excludeId });
  if (search?.trim())
    rows.andWhere(
      'trim(so.model) ILIKE :pattern AND lower(trim(so.model)) <> lower(:term)',
      { pattern: searchPattern(search), term: search.trim() },
    );
  const results = await rows
    .select(
      '(array_agg(trim(so.model) ORDER BY so.updatedAt DESC, so.id DESC))[1]',
      'label',
    )
    .groupBy('lower(trim(so.model))')
    .orderBy('MAX(so.updatedAt)', 'DESC')
    .addOrderBy('lower(trim(so.model))')
    .limit(8)
    .getRawMany<{ label: string }>();
  return results.map((row) => row.label);
}

export async function listOrders(
  repository: Repository<ServiceOrder>,
  query: OrderListQuery,
  user: Viewer,
) {
  const {
    page,
    limit = 20,
    search,
    status,
    deviceId,
    storeId,
    subStatus,
    sort,
  } = query;
  const base = visibleOrders(repository, user)
    .leftJoin('so.device', 'device')
    .leftJoin('so.store', 'store')
    .leftJoin('so.repairStatus', 'rs', `rs.id IN (${latest('repair_status')})`);

  // Filter choices use the same permissions, independent of search and page.
  const options = base
    .clone()
    .select([
      "jsonb_agg(DISTINCT jsonb_build_object('id', device.id, 'name', device.name)) FILTER (WHERE device.id IS NOT NULL) AS devices",
      "jsonb_agg(DISTINCT jsonb_build_object('id', store.id, 'name', store.\"storeName\")) FILTER (WHERE store.id IS NOT NULL) AS stores",
      `array_agg(DISTINCT ${statusLabel}) AS statuses`,
    ]);

  const rows = base
    .leftJoin('so.customer', 'customer')
    .leftJoin('so.deviceBrand', 'brand');
  if (status === 'active') rows.andWhere('NOT so.cloused AND NOT so.canceled');
  if (status === 'completed') rows.andWhere('so.cloused');
  if (status === 'canceled') rows.andWhere('so.canceled');
  if (deviceId) rows.andWhere('so.deviceId = :deviceId', { deviceId });
  if (storeId) rows.andWhere('so.storeId = :storeId', { storeId });
  if (subStatus && subStatus !== 'all')
    rows.andWhere(`${statusLabel} = :subStatus`, { subStatus });
  if (search?.trim()) {
    const columns = [
      'so.orderCode',
      "concat_ws(' ', customer.firstName, customer.lastName)",
      'so.serial',
      'so.bin',
      'device.name',
      'brand.name',
      'so.model',
      'so.defectivePart',
    ];
    rows.andWhere(
      '(' + columns.map((column) => column + ' ILIKE :term').join(' OR ') + ')',
      { term: searchPattern(search) },
    );
  }

  const count = rows.clone();
  rows
    .leftJoin('so.center', 'center')
    .leftJoin(
      'so.warranties',
      'w',
      `w.id IN (${latest('service_order_warranties')})`,
    )
    .select([
      'so.id',
      'so.orderCode',
      'so.createdAt',
      'so.updatedAt',
      'so.cloused',
      'so.canceled',
      'so.serial',
      'so.bin',
      'so.lock',
      'so.defectivePart',
      'so.model',
      'so.isWarrantyOrder',
      'so.warrantyDecision',
      'so.price',
      'so.totalCost',
      'so.repairCost',
      'so.advancePayment',
      'customer.firstName',
      'customer.lastName',
      'customer.phone',
      'device.name',
      'brand.name',
      'center.centerName',
      'rs.id',
      'rs.status',
      'rs.createdAt',
      'w.id',
      'w.status',
      'w.createdAt',
      'w.warrantyEndDate',
      'w.warrantyVoidReason',
    ]);
  if (sort === 'customer')
    rows.orderBy('customer.firstName').addOrderBy('customer.lastName');
  else if (sort === 'orderCode') rows.orderBy('so.orderCode');
  else if (sort === 'totalCost')
    rows.orderBy('so.totalCost', 'DESC', 'NULLS LAST');
  else rows.orderBy('so.createdAt', 'DESC');
  rows
    .addOrderBy('so.id', 'DESC')
    .offset((page - 1) * limit)
    .limit(limit);

  const [orders, total, filters] = await Promise.all([
    rows.getMany(),
    count.getCount(),
    options.getRawOne(),
  ]);
  const data = orders.map(({ repairStatus, ...order }) => {
    const last = repairStatus[0];
    return {
      ...order,
      lastRepairStatus: last
        ? { id: last.id, status: last.status, date: last.createdAt }
        : null,
    };
  });
  return {
    data,
    total,
    page,
    limit,
    filters: {
      devices: filters?.devices ?? [],
      stores: filters?.stores ?? [],
      statuses: filters?.statuses ?? [],
    },
  };
}
