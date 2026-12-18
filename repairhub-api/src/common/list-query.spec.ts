import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CustomerListQuery } from '../customers/dto/customer-list-query';
import { OrderListQuery } from '../service_orders/dto/order-list-query';

describe('List parameters', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const parse = (
    query: object,
    metatype: typeof OrderListQuery | typeof CustomerListQuery,
  ) => pipe.transform(query, { type: 'query', metatype });

  it('uses the default views and converts HTTP page numbers', async () => {
    expect(await parse({}, OrderListQuery)).toMatchObject({
      status: 'active',
      sort: 'date',
      page: 1,
    });
    expect(
      await parse({ page: '2', limit: '25' }, CustomerListQuery),
    ).toMatchObject({ page: 2, limit: 25, sort: 'name', type: 'all' });
  });

  it.each([
    { limit: '101' },
    { page: '0' },
    { page: '2.5' },
    { sort: 'invalid' },
    { employeeId: '7' },
    { search: 'x'.repeat(201) },
  ])('rejects %j', async (query) => {
    for (const dto of [OrderListQuery, CustomerListQuery]) {
      await expect(parse(query, dto)).rejects.toThrow(BadRequestException);
    }
  });

  it('validates the specific filters', async () => {
    await expect(parse({ type: 'other' }, CustomerListQuery)).rejects.toThrow(
      BadRequestException,
    );
    await expect(parse({ storeId: '-1' }, OrderListQuery)).rejects.toThrow(
      BadRequestException,
    );
    await expect(parse({ status: 'closed' }, OrderListQuery)).rejects.toThrow(
      BadRequestException,
    );
  });
});
