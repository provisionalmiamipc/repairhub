import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { CustomersService } from '../src/customers/customers.service';
import { Customer } from '../src/customers/entities/customer.entity';

// Opt in with a disposable PostgreSQL socket. Never read DATABASE_URL or .env.
const socket = process.env.CONTACT_TEST_SOCKET;
(socket?.startsWith('/tmp/') ? describe : describe.skip)(
  'Customer contact checks',
  () => {
    const schema = 'contact_test_' + randomUUID().replace(/-/g, '');
    let db: DataSource;
    let service: CustomersService;
    const input = {
      firstName: 'Ana',
      lastName: 'Test',
      centerId: 1,
      storeId: 1,
      gender: 'Female' as const,
      b2b: false,
      discount: 0,
    };

    beforeAll(async () => {
      db = await new DataSource({
        type: 'postgres',
        host: socket,
        port: 55439,
        database: 'postgres',
        username: process.env.USER,
        schema,
        entities: [join(__dirname, '../src/**/*.entity.ts')],
        synchronize: false,
      }).initialize();
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(`CREATE TABLE "${schema}".customers (
      id serial PRIMARY KEY, "customerCode" text UNIQUE, "centerId" int, "storeId" int,
      "firstName" text, "lastName" text, phone text, email text, city text, gender text,
      "extraInfo" text, b2b boolean, discount int, "createdAt" timestamp DEFAULT now(),
      "updatedAt" timestamp DEFAULT now())`);
      for (const table of ['centers', 'stores']) {
        const columns = db
          .getMetadata(table)
          .columns.map(
            (c) =>
              '"' + c.databaseName + '" ' + (c.isPrimary ? 'integer' : 'text'),
          );
        await db.query(
          `CREATE TABLE "${schema}"."${table}" (${columns.join(',')})`,
        );
      }
      service = new CustomersService(db.getRepository(Customer));
    });
    afterAll(async () => {
      if (db?.isInitialized) {
        await db.query(`DROP SCHEMA "${schema}" CASCADE`);
        await db.destroy();
      }
    });

    it('returns only the name and code for each matching contact', async () => {
      const a = await service.create({ ...input, email: 'Test@example.com' });
      const b = await service.create({ ...input, phone: '+1 555-123-4567' });
      const matches = await service.checkContact({
        centerId: 1,
        email: 'test@EXAMPLE.COM',
        phone: '15551234567',
      });
      const name = { firstName: input.firstName, lastName: input.lastName };
      expect(JSON.parse(JSON.stringify(matches))).toEqual({
        email: { ...name, customerCode: a.customerCode },
        phone: { ...name, customerCode: b.customerCode },
      });
      await expect(
        service.create({ ...input, email: 'test@example.com' }),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        service.update(a.id, { phone: '15551234567' }),
      ).rejects.toMatchObject({ status: 409 });
      expect(
        (await service.update(a.id, { email: 'test@example.com' }))?.email,
      ).toBe('test@example.com');
    });

    it('allows empty contacts, and rechecks retained values when moving centers', async () => {
      await service.create(input);
      await service.create(input);
      const a = await service.create({ ...input, phone: '5556667777' });
      await service.create({ ...input, centerId: 2, phone: '5556667777' });
      await expect(service.update(a.id, { centerId: 2 })).rejects.toMatchObject(
        { status: 409 },
      );
      expect((await service.findOne(a.id))?.centerId).toBe(1);
    });

    it('commits exactly one concurrent create for the same normalized phone', async () => {
      const results = await Promise.allSettled(
        ['555-999-0000', '5559990000'].map((phone) =>
          service.create({ ...input, phone }),
        ),
      );
      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1);
      expect(
        results.find((result) => result.status === 'rejected'),
      ).toMatchObject({ reason: { status: 409 } });
    });
  },
);
