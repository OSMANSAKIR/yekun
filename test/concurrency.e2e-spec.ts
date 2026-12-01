import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import request, { Response } from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { balanceOf, openAccount } from './setup/fixtures';
import { createTestApp } from './setup/test-app';

const errorCodeOf = (res: Response) => (res.body as { errorCode?: string }).errorCode;

describe('Concurrency (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Every account balance must equal the sum of its ledger lines (credits - debits). */
  const expectLedgerMatchesBalances = async (accountIds: string[]) => {
    const rows = await prisma.$queryRaw<{ balance: Prisma.Decimal; ledger: Prisma.Decimal }[]>`
      SELECT a.balance,
             COALESCE(SUM(CASE l.direction WHEN 'CREDIT' THEN l.amount ELSE -l.amount END), 0) AS ledger
      FROM accounts a LEFT JOIN ledger_entries l ON l.account_id = a.id
      WHERE a.id = ANY(${accountIds}::uuid[])
      GROUP BY a.id`;
    expect(rows).toHaveLength(accountIds.length);
    for (const row of rows) {
      expect(row.balance.toFixed(4)).toBe(row.ledger.toFixed(4));
    }
  };

  it('keeps money conserved under 100 parallel transfers in both directions', async () => {
    const accounts = await Promise.all(
      Array.from({ length: 4 }, () => openAccount(app, { initialBalance: '1000.00' })),
    );
    // Deterministic pattern: every ordered pair (A->B and B->A) occurs, amounts vary.
    const transfers = Array.from({ length: 100 }, (_, i) => ({
      sourceAccountId: accounts[i % 4],
      targetAccountId: accounts[(i + 1 + (i % 3)) % 4],
      amount: `${(i % 7) * 37 + 13}.${String(i % 100).padStart(2, '0')}`,
    }));

    const responses = await Promise.all(
      transfers.map((body) => api().post('/api/v1/transactions/transfers').send(body)),
    );

    // (d) No deadlock or other technical error leaks out: only success or a business rejection.
    const unexpected = responses.filter(
      (res) => res.status !== 201 && errorCodeOf(res) !== 'INSUFFICIENT_BALANCE',
    );
    expect(unexpected.map((res) => res.status)).toEqual([]);

    // Expected balances replayed from the successful responses only.
    const expected = new Map(accounts.map((id) => [id, new Prisma.Decimal('1000')]));
    responses.forEach((res, i) => {
      if (res.status !== 201) return;
      const { sourceAccountId, targetAccountId, amount } = transfers[i];
      expected.set(sourceAccountId, expected.get(sourceAccountId)!.minus(amount));
      expected.set(targetAccountId, expected.get(targetAccountId)!.plus(amount));
    });

    const balances = await Promise.all(accounts.map((id) => balanceOf(app, id)));
    // (a) total money in the system is unchanged, (b) nothing went negative.
    const total = balances.reduce((sum, b) => sum.plus(b), new Prisma.Decimal(0));
    expect(total.toFixed(4)).toBe('4000.0000');
    balances.forEach((balance, i) => {
      expect(new Prisma.Decimal(balance).isNegative()).toBe(false);
      expect(balance).toBe(expected.get(accounts[i])!.toFixed(4));
    });

    // (c) recorded SUCCESS/FAILED transfers match the responses, each success has exactly 2 ledger lines.
    const succeeded = responses.filter((res) => res.status === 201).length;
    const counts = await prisma.transaction.groupBy({
      by: ['status'],
      where: { type: 'TRANSFER', sourceAccountId: { in: accounts } },
      _count: true,
    });
    expect(Object.fromEntries(counts.map((c) => [c.status, c._count]))).toEqual(
      succeeded === 100 ? { SUCCESS: 100 } : { SUCCESS: succeeded, FAILED: 100 - succeeded },
    );
    expect(
      await prisma.ledgerEntry.count({
        where: { accountId: { in: accounts }, transaction: { type: 'TRANSFER' } },
      }),
    ).toBe(succeeded * 2);
    await expectLedgerMatchesBalances(accounts);
  });

  it('lets exactly the affordable number of 50 parallel withdrawals succeed', async () => {
    const accountId = await openAccount(app, { initialBalance: '1000' });

    const responses = await Promise.all(
      Array.from({ length: 50 }, () =>
        api().post('/api/v1/transactions/withdrawals').send({ accountId, amount: '100' }),
      ),
    );

    const statuses = responses.map((res) => res.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(responses.filter((res) => errorCodeOf(res) === 'INSUFFICIENT_BALANCE')).toHaveLength(40);
    expect(await balanceOf(app, accountId)).toBe('0.0000');
    expect(
      await prisma.transaction.count({
        where: {
          sourceAccountId: accountId,
          status: 'FAILED',
          failureReason: 'INSUFFICIENT_BALANCE',
        },
      }),
    ).toBe(40);
    await expectLedgerMatchesBalances([accountId]);
  });

  it('executes 10 parallel requests with the same Idempotency-Key exactly once', async () => {
    const accountId = await openAccount(app);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        api()
          .post('/api/v1/transactions/deposits')
          .set('Idempotency-Key', 'parallel-deposit-1')
          .send({ accountId, amount: '50' }),
      ),
    );

    // One request executes; the others either replay it (200) or see it still in progress (409).
    const statuses = responses.map((res) => res.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.every((s) => [200, 201, 409].includes(s))).toBe(true);
    const referenceNos = new Set(
      responses
        .filter((res) => res.status !== 409)
        .map((res) => (res.body as { referenceNo: string }).referenceNo),
    );
    expect(referenceNos.size).toBe(1);
    expect(await balanceOf(app, accountId)).toBe('50.0000');
    expect(await prisma.transaction.count({ where: { targetAccountId: accountId } })).toBe(1);
  });
});
