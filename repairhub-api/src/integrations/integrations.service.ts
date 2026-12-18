import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Customer } from '../customers/entities/customer.entity';
import { CustomersQueryDto } from './dto/customers-query.dto';

const fields = [
  'id',
  'customerCode',
  'firstName',
  'lastName',
  'phone',
  'email',
  'city',
  'centerId',
  'updatedAt',
] as const satisfies readonly (keyof Customer)[];

@Injectable()
export class IntegrationsService {
  constructor(
    @InjectRepository(Customer)
    private readonly repository: Repository<Customer>,
    private readonly config: ConfigService,
  ) {}

  async customers({ afterId, limit = 100, updatedSince }: CustomersQueryDto) {
    const center = this.config.get<string>('N8N_INTEGRATION_CENTER_ID');
    if (
      center !== undefined &&
      (!/^[1-9]\d*$/.test(center) || Number(center) > 2147483647)
    ) {
      throw new ServiceUnavailableException();
    }

    const rows = await this.repository.find({
      select: [...fields],
      loadEagerRelations: false,
      where: {
        ...(center !== undefined && { centerId: Number(center) }),
        ...(afterId !== undefined && { id: MoreThan(afterId) }),
        ...(updatedSince && {
          updatedAt: MoreThanOrEqual(new Date(updatedSince)),
        }),
      },
      order: { id: 'ASC' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    return {
      data: rows
        .slice(0, limit)
        .map((row) =>
          Object.fromEntries(
            fields.map((field) => [field, row[field] ?? null]),
          ),
        ),
      nextCursor: hasMore ? rows[limit - 1].id : null,
      hasMore,
    };
  }
}
