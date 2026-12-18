import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { JwtAnyGuard } from '../src/auth/guards/jwt-any.guard';
import { JwtUserStrategy } from '../src/auth/strategies/jwt-user.strategy';
import { JwtEmployeeStrategy } from '../src/auth/strategies/jwt-employee.strategy';
import { CustomersModule } from '../src/customers/customers.module';
import { Customer } from '../src/customers/entities/customer.entity';
import { Employee } from '../src/employees/entities/employee.entity';
import { IntegrationsModule } from '../src/integrations/integrations.module';

describe('GET /api/integrations/customers', () => {
  let app: INestApplication;
  const path = '/api/integrations/customers';
  const key = randomUUID();
  const secret = randomUUID();
  const jwt = new JwtService({ secret }).sign({ sub: 1 });
  const find = jest.fn();
  const get = jest.fn();
  const fetchPage = () =>
    request(app.getHttpServer()).get(path).set('X-API-Key', key);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        IntegrationsModule,
        CustomersModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: JwtAnyGuard },
        JwtUserStrategy,
        JwtEmployeeStrategy,
        { provide: getRepositoryToken(Employee), useValue: {} },
      ],
    })
      .overrideProvider(ConfigService)
      .useValue({ get, getOrThrow: () => secret })
      .overrideProvider(getRepositoryToken(Customer))
      .useValue({ find })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.listen(0, '127.0.0.1');
  });
  beforeEach(() => {
    find.mockReset().mockResolvedValue([]);
    get
      .mockReset()
      .mockImplementation((name) =>
        name === 'N8N_INTEGRATION_API_KEY' ? key : '7',
      );
  });
  afterAll(async () => {
    await app.close();
  });

  it('keeps the authentication mechanisms separate', async () => {
    const client = request(app.getHttpServer());
    await client.get(path).expect(401);
    await client.get(path).set('X-API-Key', 'wrong').expect(401);
    await client
      .get(path)
      .set('Authorization', 'Bearer ' + jwt)
      .expect(401);
    await client.get('/api/customers').set('X-API-Key', key).expect(401);
    await client.post(path).set('X-API-Key', key).expect(404);
    expect(find).not.toHaveBeenCalled();
    await client
      .get('/api/customers')
      .set('Authorization', 'Bearer ' + jwt)
      .expect(200);
  });

  it.each([undefined, '', '   '])(
    'rejects unconfigured key %j',
    async (value) => {
      get.mockReturnValue(value);
      await fetchPage().expect(503);
      expect(find).not.toHaveBeenCalled();
    },
  );

  it('projects contacts and applies the server center despite headers', async () => {
    const row = {
      id: 8,
      customerCode: 'CU00008',
      firstName: 'Ana',
      lastName: 'Sol',
      phone: null,
      email: null,
      city: null,
      centerId: 7,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    find.mockResolvedValue([
      {
        ...row,
        updatedAt: new Date(row.updatedAt),
        discount: 20,
        center: {},
        orders: [],
        extraInfo: 'private',
      },
      { id: 11 },
    ]);
    await fetchPage()
      .set('x-center-id', '99')
      .query({ afterId: 0, limit: 1, updatedSince: row.updatedAt })
      .expect('Cache-Control', 'no-store')
      .expect(200, { data: [row], nextCursor: 8, hasMore: true });
    expect(find.mock.calls[0][0].where.centerId).toBe(7);
  });

  it('accepts the maximum and returns an empty last page', async () => {
    await fetchPage()
      .query({ limit: 200 })
      .expect(200, { data: [], nextCursor: null, hasMore: false });
    expect(find.mock.calls[0][0].take).toBe(201);
  });

  it.each([
    'limit=0',
    'limit=201',
    'limit=1.5',
    'limit=1e2',
    'limit=1&limit=2',
    'afterId=-1',
    'afterId=',
    'afterId=2147483648',
    'updatedSince=invalid',
    'updatedSince=2025-02-29T00:00:00Z',
    'updatedSince=2026-01-01T24:00:01Z',
    'centerId=2',
  ])('rejects %s', async (query) => {
    await fetchPage().query(query).expect(400);
    expect(find).not.toHaveBeenCalled();
  });

  it('limits repeated attempts and resets after a minute', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 120000);
    try {
      for (let i = 0; i < 60; i++) await fetchPage().expect(200);
      await fetchPage().expect(429).expect('Retry-After', '60');
      await request(app.getHttpServer()).get(path).expect(401);
      now.mockReturnValue(Date.now() + 60000);
      await fetchPage().expect(200);
    } finally {
      now.mockRestore();
    }
  });
});
