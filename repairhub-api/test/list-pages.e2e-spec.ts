import { join } from 'node:path';
import { DataSource, QueryRunner } from 'typeorm';
import { CustomersService } from '../src/customers/customers.service';
import { CustomerListQuery } from '../src/customers/dto/customer-list-query';
import { Customer } from '../src/customers/entities/customer.entity';
import { ServiceOrder } from '../src/service_orders/entities/service_order.entity';
import { OrderListQuery } from '../src/service_orders/dto/order-list-query';
import { listOrders, suggestModels } from '../src/service_orders/order-list';

// Use only a dedicated local PostgreSQL socket. All fixtures are session-local views.
const socket = process.env.PAGING_TEST_SOCKET;
(socket ? describe : describe.skip)('PostgreSQL list pages', () => {
  let db: DataSource;
  let runner: QueryRunner;
  let customers: CustomersService;
  const orders = (query: Partial<OrderListQuery>, user = {}) =>
    listOrders(
      runner.manager.getRepository(ServiceOrder),
      Object.assign(new OrderListQuery(), query),
      user,
    );

  beforeAll(async () => {
    db = await new DataSource({
      type: 'postgres',
      host: socket,
      port: 55439,
      database: 'postgres',
      username: process.env.USER,
      entities: [join(__dirname, '../src/**/*.entity.ts')],
      synchronize: false,
    }).initialize();
    runner = db.createQueryRunner();
    await runner.connect();
    await runner.query(`
      CREATE TEMP VIEW customers AS SELECT i id, 'CU'||i "customerCode",
        1 "storeId",1 "centerId",'Ana' "firstName",'Sol'||i "lastName",
        NULL::text phone,NULL::text email, CASE WHEN i=33 THEN '100%' ELSE 'Town' END city,
        'Female' gender, NULL::text "extraInfo", i%2=0 b2b, 0 discount,
        now() "createdAt", now() "updatedAt" FROM generate_series(1,55) i;
      CREATE TEMP VIEW devices AS SELECT i id,'Device'||i name FROM generate_series(1,2) i;
      CREATE TEMP VIEW stores AS SELECT i id,'Store'||i "storeName" FROM generate_series(1,2) i;
      CREATE TEMP VIEW centers AS SELECT 1 id,'Center' "centerName";
      CREATE TEMP VIEW device_brands AS SELECT 1 id,'Brand' name;
      CREATE TEMP VIEW service_orders AS SELECT i id, 'SO'||i "orderCode", i "customerId",
        1 "centerId", 1 "deviceBrandId", CASE WHEN i=1 THEN 2 ELSE 1 END "deviceId",
        CASE WHEN i=1 THEN 2 ELSE 1 END "storeId", i "assignedTechId", i+1 "createdById",
        i=2 cloused,i=3 canceled, false "lock", false "isWarrantyOrder", NULL::text "warrantyDecision",
        'B'||i bin, 'serial'||i serial, 'model'||(i%12) model,'issue' "defectivePart",
        1 price, i "totalCost", 1 "advancePayment",1 "repairCost",now() "createdAt",now() "updatedAt"
        FROM generate_series(1,55) i;
      CREATE TEMP VIEW repair_status AS SELECT i id,55 "serviceOrderId", now() "createdAt",
        CASE WHEN i=2 THEN 'Repaired' ELSE 'Pending' END status FROM generate_series(1,2) i;
      CREATE TEMP VIEW service_order_warranties AS SELECT i id, 55 "serviceOrderId", now() "createdAt",
        'active' status,now() "warrantyEndDate",NULL::text "warrantyVoidReason" FROM generate_series(1,2) i;
    `);
    customers = new CustomersService(runner.manager.getRepository(Customer));
  });
  afterAll(async () => {
    await runner?.release();
    await db?.destroy();
  });

  it('filters customers before paging, including literal SQL wildcards', async () => {
    const page = await customers.page({
      ...new CustomerListQuery(),
      page: 2,
      type: 'b2b',
    });
    expect(page.total).toBe(27);
    expect(page.data).toHaveLength(2);
    expect(
      (
        await customers.page({ ...new CustomerListQuery(), search: '%' })
      ).data.map((c) => c.id),
    ).toEqual([33]);
  });
  it('orders tied dates consistently without duplicating status or warranty history', async () => {
    const first = await orders({});
    expect(first.total).toBe(53);
    expect(first.data).toHaveLength(20);
    expect(first.data[0]).toMatchObject({
      id: 55,
      lastRepairStatus: { status: 'Repaired' },
      warranties: [{ id: 2 }],
      customer: { firstName: 'Ana' },
    });
    expect(first.filters.devices).toHaveLength(2);
    expect(first.filters.statuses).toEqual(['No status', 'Repaired']);
    expect((await orders({ page: 2 })).data[0].id).toBe(35);
  });
  it('combines filters across the full data set', async () => {
    const result = await orders({
      search: 'ana sol1',
      deviceId: 2,
      storeId: 2,
      subStatus: 'No status',
      sort: 'customer',
    });
    expect(result.data.map((o) => o.id)).toEqual([1]);
    expect((await orders({ subStatus: 'Pending' })).total).toBe(0);
    expect((await orders({ status: 'completed' })).total).toBe(1);
    expect((await orders({ status: 'canceled' })).total).toBe(1);
  });
  it('scopes rows, counts and filter choices to the expert', async () => {
    const expert = { employee_type: 'Expert', employeeId: 8 };
    const result = await orders({ status: 'all' }, expert);
    expect(result.data.map((o) => o.id)).toEqual([8, 7]);
    expect(result.total).toBe(2);
    expect(result.filters.devices).toHaveLength(1);
    expect(
      (await orders({ status: 'all' }, { ...expert, isCenterAdmin: true }))
        .total,
    ).toBe(55);
  });
  it('limits model suggestions and respects exclusions and expert scope', async () => {
    const repo = runner.manager.getRepository(ServiceOrder);
    const params = { deviceId: 1, deviceBrandId: 1 };
    expect(await suggestModels(repo, params, {})).toHaveLength(8);
    expect(
      await suggestModels(
        repo,
        { ...params, excludeId: 7, search: 'mod' },
        { employee_type: 'Expert', employeeId: 8 },
      ),
    ).toEqual(['model8']);
  });
});
