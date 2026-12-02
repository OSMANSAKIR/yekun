import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { hashPassword } from '../src/auth/password-hasher';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { balanceOf, openAccount } from './setup/fixtures';
import { authorizedApi, createTestApp } from './setup/test-app';

interface TransactionBody {
  id: string;
  referenceNo: string;
  status: string;
}

describe('Money movements (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => authorizedApi(app);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('deposits money and writes a CREDIT ledger line with the resulting balance', async () => {
    const accountId = await openAccount(app);

    const res = await api()
      .post('/api/v1/transactions/deposits')
      .send({ accountId, amount: '100.1234' })
      .expect(201);

    expect(res.body).toMatchObject({
      type: 'DEPOSIT',
      status: 'SUCCESS',
      amount: '100.1234',
      currency: 'TRY',
      referenceNo: expect.stringMatching(/^TRX-\d{8}-\d{8}$/) as string,
    });
    expect(await balanceOf(app, accountId)).toBe('100.1234');
    const [entry] = await prisma.ledgerEntry.findMany({
      where: { transactionId: (res.body as TransactionBody).id },
    });
    expect(entry).toMatchObject({ direction: 'CREDIT' });
    expect(entry.balanceAfter.toFixed(4)).toBe('100.1234');
  });

  it('withdraws money', async () => {
    const accountId = await openAccount(app, { initialBalance: '50' });

    await api()
      .post('/api/v1/transactions/withdrawals')
      .send({ accountId, amount: '20.5' })
      .expect(201);

    expect(await balanceOf(app, accountId)).toBe('29.5000');
  });

  it('transfers money between two accounts of the same currency', async () => {
    const source = await openAccount(app, { initialBalance: '300' });
    const target = await openAccount(app, { initialBalance: '10' });

    const res = await api()
      .post('/api/v1/transactions/transfers')
      .send({ sourceAccountId: source, targetAccountId: target, amount: '120' })
      .expect(201);

    expect(res.body).toMatchObject({
      type: 'TRANSFER',
      sourceAccountId: source,
      targetAccountId: target,
    });
    expect(await balanceOf(app, source)).toBe('180.0000');
    expect(await balanceOf(app, target)).toBe('130.0000');
  });

  describe('business rule violations are rejected with 422 and recorded as FAILED', () => {
    const expectRecordedFailure = async (sourceAccountId: string, failureReason: string) => {
      const failed = await prisma.transaction.findFirst({
        where: { sourceAccountId, status: 'FAILED' },
      });
      expect(failed).toMatchObject({ failureReason });
      expect(failed?.completedAt).not.toBeNull();
    };

    it('insufficient balance', async () => {
      const accountId = await openAccount(app, { initialBalance: '10' });

      const res = await api()
        .post('/api/v1/transactions/withdrawals')
        .send({ accountId, amount: '10.0001' })
        .expect(422);

      expect(res.body).toMatchObject({ errorCode: 'INSUFFICIENT_BALANCE' });
      expect(await balanceOf(app, accountId)).toBe('10.0000');
      await expectRecordedFailure(accountId, 'INSUFFICIENT_BALANCE');
    });

    it('passive target account', async () => {
      const source = await openAccount(app, { initialBalance: '10' });
      const target = await openAccount(app);
      await api()
        .patch(`/api/v1/accounts/${target}/status`)
        .send({ status: 'PASSIVE' })
        .expect(200);

      const res = await api()
        .post('/api/v1/transactions/transfers')
        .send({ sourceAccountId: source, targetAccountId: target, amount: '1' })
        .expect(422);

      expect(res.body).toMatchObject({ errorCode: 'ACCOUNT_NOT_ACTIVE' });
      await expectRecordedFailure(source, 'ACCOUNT_NOT_ACTIVE');
    });

    it('currency mismatch', async () => {
      const source = await openAccount(app, { initialBalance: '10' });
      const target = await openAccount(app, { currency: 'USD' });

      const res = await api()
        .post('/api/v1/transactions/transfers')
        .send({ sourceAccountId: source, targetAccountId: target, amount: '1' })
        .expect(422);

      expect(res.body).toMatchObject({ errorCode: 'CURRENCY_MISMATCH' });
      await expectRecordedFailure(source, 'CURRENCY_MISMATCH');
    });
  });

  it('rejects a transfer to the same account without recording it', async () => {
    const accountId = await openAccount(app, { initialBalance: '10' });

    const res = await api()
      .post('/api/v1/transactions/transfers')
      .send({ sourceAccountId: accountId, targetAccountId: accountId, amount: '1' })
      .expect(422);

    expect(res.body).toMatchObject({ errorCode: 'SAME_ACCOUNT_TRANSFER' });
    expect(await prisma.transaction.count({ where: { sourceAccountId: accountId } })).toBe(0);
  });

  it('returns 404 for an unknown account', async () => {
    const res = await api()
      .post('/api/v1/transactions/deposits')
      .send({ accountId: '00000000-0000-4000-8000-000000000000', amount: '1' })
      .expect(404);

    expect(res.body).toMatchObject({ errorCode: 'ACCOUNT_NOT_FOUND' });
  });

  it.each([
    ['a JSON number', 10],
    ['zero', '0'],
    ['a negative amount', '-5'],
    ['more than 4 fractional digits', '1.00001'],
  ])('rejects %s as amount', async (_case, amount) => {
    const accountId = await openAccount(app);

    const res = await api()
      .post('/api/v1/transactions/deposits')
      .send({ accountId, amount })
      .expect(400);

    expect(res.body).toMatchObject({ errorCode: 'VALIDATION_ERROR' });
  });

  describe('Idempotency-Key', () => {
    it('replays the original result instead of moving money twice', async () => {
      const accountId = await openAccount(app);
      const deposit = () =>
        api()
          .post('/api/v1/transactions/deposits')
          .set('Idempotency-Key', 'deposit-once-1')
          .send({ accountId, amount: '75' });

      const first = await deposit().expect(201);
      const retry = await deposit().expect(200);

      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect((retry.body as TransactionBody).id).toBe((first.body as TransactionBody).id);
      expect(await balanceOf(app, accountId)).toBe('75.0000');
    });

    it('replays a failure as the same failure', async () => {
      const accountId = await openAccount(app);
      const withdraw = () =>
        api()
          .post('/api/v1/transactions/withdrawals')
          .set('Idempotency-Key', 'withdraw-fail-1')
          .send({ accountId, amount: '5' })
          .expect(422);

      await withdraw();
      const retry = await withdraw();

      expect(retry.body).toMatchObject({ errorCode: 'INSUFFICIENT_BALANCE' });
      expect(await prisma.transaction.count({ where: { sourceAccountId: accountId } })).toBe(1);
    });

    it('rejects reusing a key for a different request', async () => {
      const accountId = await openAccount(app);
      const deposit = (amount: string) =>
        api()
          .post('/api/v1/transactions/deposits')
          .set('Idempotency-Key', 'deposit-reused-1')
          .send({ accountId, amount });

      await deposit('10').expect(201);
      const res = await deposit('11').expect(422);

      expect(res.body).toMatchObject({ errorCode: 'IDEMPOTENCY_KEY_REUSED' });
    });

    it('rejects a malformed key', async () => {
      const accountId = await openAccount(app);

      await api()
        .post('/api/v1/transactions/deposits')
        .set('Idempotency-Key', 'not valid!')
        .send({ accountId, amount: '1' })
        .expect(400);
    });
  });

  describe('audit trail', () => {
    it('records the logged-in operator as performedBy, on success, failure and replay', async () => {
      const operator = await prisma.user.create({
        data: { username: 'auditor', passwordHash: await hashPassword('Audit-pass1') },
      });
      const login = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'auditor', password: 'Audit-pass1' })
        .expect(200);
      const token = `Bearer ${(login.body as { accessToken: string }).accessToken}`;
      const accountId = await openAccount(app);
      const asOperator = (path: string, body: object, key: string) =>
        request(app.getHttpServer())
          .post(`/api/v1/transactions/${path}`)
          .set('Authorization', token)
          .set('Idempotency-Key', key)
          .send(body);
      const performerOf = async (id: string) =>
        (
          (await api().get(`/api/v1/transactions/${id}`).expect(200)).body as {
            performedBy: unknown;
          }
        ).performedBy;

      const deposit = await asOperator('deposits', { accountId, amount: '50' }, 'audit-1').expect(
        201,
      );
      const failed = await asOperator(
        'withdrawals',
        { accountId, amount: '500' },
        'audit-2',
      ).expect(422);
      // The same key replayed by another operator returns the original record unchanged.
      await api()
        .post('/api/v1/transactions/deposits')
        .set('Idempotency-Key', 'audit-1')
        .send({ accountId, amount: '50' })
        .expect(200);

      const expected = { id: operator.id, username: 'auditor' };
      expect(await performerOf((deposit.body as TransactionBody).id)).toEqual(expected);
      const failedRow = await prisma.transaction.findFirstOrThrow({
        where: { sourceAccountId: accountId, status: 'FAILED' },
      });
      expect(failed.body).toMatchObject({ errorCode: 'INSUFFICIENT_BALANCE' });
      expect(await performerOf(failedRow.id)).toEqual(expected);
    });
  });
});
