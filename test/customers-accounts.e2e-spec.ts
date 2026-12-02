import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { E2E_USER, resetDatabase } from './setup/database';
import { authorizedApi, createTestApp } from './setup/test-app';

describe('Customers & accounts (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => authorizedApi(app);
  const newCustomer = {
    name: '  Ayşe Yılmaz ',
    email: 'Ayse.Yilmaz@Example.com',
    nationalId: '10000000146',
    phone: '+905551112233',
  };

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase(app.get(PrismaService));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('customers', () => {
    let customerId: string;

    it('creates a customer with normalized name and email', async () => {
      const res = await api().post('/api/v1/customers').send(newCustomer).expect(201);

      expect(res.body).toMatchObject({ name: 'Ayşe Yılmaz', email: 'ayse.yilmaz@example.com' });
      customerId = (res.body as { id: string }).id;
    });

    it('rejects a duplicate email regardless of case', async () => {
      const res = await api()
        .post('/api/v1/customers')
        .send({ ...newCustomer, nationalId: '10000000147', email: 'AYSE.YILMAZ@example.com' })
        .expect(409);

      expect(res.body).toMatchObject({ errorCode: 'CUSTOMER_ALREADY_EXISTS' });
    });

    it('reports every invalid and unknown field', async () => {
      const res = await api()
        .post('/api/v1/customers')
        .send({ name: '', email: 'not-an-email', nationalId: '123', isAdmin: true })
        .expect(400);

      expect(res.body).toMatchObject({ errorCode: 'VALIDATION_ERROR' });
      expect((res.body as { details: string[] }).details).toEqual(
        expect.arrayContaining([
          'property isAdmin should not exist',
          'email must be an email',
          'nationalId must be exactly 11 digits',
        ]),
      );
    });

    it('updates a customer but not its national id', async () => {
      await api()
        .patch(`/api/v1/customers/${customerId}`)
        .send({ nationalId: '99999999999' })
        .expect(400);

      const res = await api()
        .patch(`/api/v1/customers/${customerId}`)
        .send({ phone: '+905559998877' })
        .expect(200);

      expect(res.body).toMatchObject({ phone: '+905559998877', nationalId: '10000000146' });
    });

    it('lists customers with pagination metadata and caps the page size', async () => {
      const res = await api().get('/api/v1/customers?page=1&size=10').expect(200);

      expect(res.body).toMatchObject({ page: 1, size: 10, totalItems: 1, totalPages: 1 });
      await api().get('/api/v1/customers?size=1000').expect(400);
    });

    it('returns 404 for an unknown customer and 400 for a malformed id', async () => {
      const res = await api()
        .get('/api/v1/customers/00000000-0000-4000-8000-000000000000')
        .expect(404);

      expect(res.body).toMatchObject({ errorCode: 'CUSTOMER_NOT_FOUND' });
      const malformed = await api().get('/api/v1/customers/not-a-uuid').expect(400);
      expect(malformed.body).toMatchObject({ errorCode: 'VALIDATION_ERROR' });
    });
  });

  describe('accounts', () => {
    let customerId: string;
    let accountId: string;

    beforeAll(async () => {
      const res = await api()
        .post('/api/v1/customers')
        .send({ name: 'Mehmet Demir', email: 'mehmet@example.com', nationalId: '20000000292' });
      customerId = (res.body as { id: string }).id;
    });

    it('opens an active, zero-balance account for a customer', async () => {
      const res = await api()
        .post(`/api/v1/customers/${customerId}/accounts`)
        .send({ currency: 'TRY' })
        .expect(201);

      expect(res.body).toMatchObject({
        customerId,
        currency: 'TRY',
        balance: '0.0000',
        status: 'ACTIVE',
        accountNumber: expect.stringMatching(/^TR\d{24}$/) as string,
      });
      accountId = (res.body as { id: string }).id;
    });

    it('rejects an invalid currency', async () => {
      await api()
        .post(`/api/v1/customers/${customerId}/accounts`)
        .send({ currency: 'XYZ1' })
        .expect(400);
    });

    it('does not open an account for an unknown customer', async () => {
      const res = await api()
        .post('/api/v1/customers/00000000-0000-4000-8000-000000000000/accounts')
        .send({ currency: 'TRY' })
        .expect(404);

      expect(res.body).toMatchObject({ errorCode: 'CUSTOMER_NOT_FOUND' });
    });

    it('lists the accounts of a customer (a customer can hold several)', async () => {
      await api()
        .post(`/api/v1/customers/${customerId}/accounts`)
        .send({ currency: 'USD' })
        .expect(201);

      const res = await api().get(`/api/v1/customers/${customerId}/accounts`).expect(200);

      expect(res.body).toMatchObject({ totalItems: 2 });
    });

    it('returns account details with the current balance', async () => {
      const res = await api().get(`/api/v1/accounts/${accountId}`).expect(200);

      expect(res.body).toMatchObject({ id: accountId, balance: '0.0000' });
    });

    it('switches an account between ACTIVE and PASSIVE', async () => {
      await api()
        .patch(`/api/v1/accounts/${accountId}/status`)
        .send({ status: 'PASSIVE' })
        .expect(200)
        .expect(({ body }) => expect(body).toMatchObject({ status: 'PASSIVE' }));

      await api()
        .patch(`/api/v1/accounts/${accountId}/status`)
        .send({ status: 'CLOSED' })
        .expect(400);
    });

    it('records each real status change with its operator, newest first', async () => {
      const setStatus = (status: string) =>
        api().patch(`/api/v1/accounts/${accountId}/status`).send({ status }).expect(200);
      await setStatus('ACTIVE');
      await setStatus('ACTIVE'); // no change: no history line

      const res = await api().get(`/api/v1/accounts/${accountId}/status-history`).expect(200);

      expect(res.body).toMatchObject({
        totalItems: 2,
        items: [
          { oldStatus: 'PASSIVE', newStatus: 'ACTIVE', changedBy: E2E_USER },
          { oldStatus: 'ACTIVE', newStatus: 'PASSIVE', changedBy: E2E_USER },
        ],
      });
    });

    it('pages the status history and 404s for an unknown account', async () => {
      const res = await api()
        .get(`/api/v1/accounts/${accountId}/status-history?page=2&size=1`)
        .expect(200);
      expect(res.body).toMatchObject({ page: 2, size: 1, totalItems: 2, totalPages: 2 });

      await api()
        .get('/api/v1/accounts/00000000-0000-4000-8000-000000000000/status-history')
        .expect(404);
    });

    it('finds an account by its number, written in groups and lower case, without its balance', async () => {
      const { accountNumber } = (await api().get(`/api/v1/accounts/${accountId}`)).body as {
        accountNumber: string;
      };
      const grouped = accountNumber.toLowerCase().replace(/(.{4})/g, '$1 ');

      const res = await api().get('/api/v1/accounts').query({ accountNumber: grouped }).expect(200);

      expect(res.body).toEqual({
        id: accountId,
        accountNumber,
        currency: 'TRY',
        status: 'ACTIVE',
        customerName: 'Mehmet Demir',
      });
    });

    it('answers 404 for an unknown account number and 400 for a malformed one', async () => {
      const missing = await api()
        .get('/api/v1/accounts?accountNumber=TR000000000000000000000000')
        .expect(404);
      expect(missing.body).toMatchObject({ errorCode: 'ACCOUNT_NOT_FOUND' });

      await api().get('/api/v1/accounts?accountNumber=TR12').expect(400);
      await api().get('/api/v1/accounts').expect(400);
    });

    it.each([
      ['part of the name, any case', 'ehmet DEM', ['Mehmet Demir']],
      ['the beginning of the e-mail', 'MEHMET@', ['Mehmet Demir']],
      ['the beginning of the national id', '2000000', ['Mehmet Demir']],
      ['a LIKE wildcard, taken literally', '%', []],
    ])('searches customers by %s', async (_case, q, names) => {
      const res = await api().get('/api/v1/customers').query({ q }).expect(200);

      expect((res.body as { items: { name: string }[] }).items.map((c) => c.name)).toEqual(names);
    });

    it('returns 404 for an unknown account', async () => {
      const res = await api()
        .get('/api/v1/accounts/00000000-0000-4000-8000-000000000000')
        .expect(404);

      expect(res.body).toMatchObject({ errorCode: 'ACCOUNT_NOT_FOUND' });
    });
  });
});
