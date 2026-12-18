import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Customer } from '../customers/entities/customer.entity';
import { IntegrationsService } from './integrations.service';

describe('IntegrationsService', () => {
  const find = jest.fn();
  const get = jest.fn();
  const service = new IntegrationsService(
    { find } as unknown as Repository<Customer>,
    { get } as unknown as ConfigService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('reads only the allowed columns and looks ahead one row', async () => {
    find.mockResolvedValue(
      Array.from({ length: 101 }, (_, i) => ({ id: 2 * i + 1 })),
    );
    const page = await service.customers({});
    expect(find).toHaveBeenCalledWith({
      select: [
        'id',
        'customerCode',
        'firstName',
        'lastName',
        'phone',
        'email',
        'city',
        'centerId',
        'updatedAt',
      ],
      where: {},
      order: { id: 'ASC' },
      take: 101,
      loadEagerRelations: false,
    });
    expect(page.data).toHaveLength(100);
    expect(page.nextCursor).toBe(199);
    expect(page.hasMore).toBe(true);
  });

  it('combines all filters and ends on an exactly full page', async () => {
    get.mockReturnValue('7');
    find.mockResolvedValue([{ id: 8 }]);
    const page = await service.customers({
      afterId: 5,
      limit: 1,
      updatedSince: '2026-01-01T00:00:00-06:00',
    });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          centerId: 7,
          id: MoreThan(5),
          updatedAt: MoreThanOrEqual(new Date('2026-01-01T06:00:00Z')),
        },
        take: 2,
      }),
    );
    expect(page).toMatchObject({ hasMore: false, nextCursor: null });
  });

  it.each(['', '0', '-1', '1.5', 'abc', '2147483648'])(
    'fails closed for center %j',
    async (center) => {
      get.mockReturnValue(center);
      await expect(service.customers({})).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(find).not.toHaveBeenCalled();
    },
  );
});
