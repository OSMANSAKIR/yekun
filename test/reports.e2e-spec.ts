import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { EntryDirection, Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { openAccount } from './setup/fixtures';
import { authorizedApi, createTestApp } from './setup/test-app';

describe('Reports (e2e)', () => {
  let app: INestApplication<App>;
  let accountA: string;
  let accountB: string;
  const report = async (path: string) => {
    const res = await authorizedApi(app).get(`/api/v1/reports/${path}`).expect(200);
    return res.body as Record<string, unknown>;
  };

  /**
   * Fixed history (UTC):
   *   10-30 deposit 1000 -> A          11-02 deposit 500 -> B      11-02 transfer 300 A -> B
   *   11-10 withdraw 100 <- B          11-10 deposit 50 USD -> U
   *   11-11 FAILED withdraw 5000 <- A  11-12 FAILED transfer A -> U  11-12 PENDING deposit 20 -> A
   */
  beforeAll(async () => {
    app = await createTestApp();
    const prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    accountA = await openAccount(app);
    accountB = await openAccount(app);
    const accountU = await openAccount(app, { currency: 'USD' });

    const transactions: Prisma.TransactionCreateManyInput[] = [];
    const ledger: Prisma.LedgerEntryCreateManyInput[] = [];
    const record = (
      type: TransactionType,
      amount: string,
      at: string,
      accounts: { source?: string; target?: string },
      outcome: { status?: TransactionStatus; failureReason?: string } = {},
    ) => {
      const id = randomUUID();
      const status = outcome.status ?? TransactionStatus.SUCCESS;
      transactions.push({
        id,
        type,
        amount,
        currency: accounts.target === accountU ? 'USD' : 'TRY',
        sourceAccountId: accounts.source ?? null,
        targetAccountId: accounts.target ?? null,
        status,
        failureReason: outcome.failureReason,
        createdAt: new Date(at),
        completedAt: status === TransactionStatus.PENDING ? null : new Date(at),
      });
      return (accountId: string, direction: EntryDirection, balanceAfter: string) =>
        ledger.push({
          transactionId: id,
          accountId,
          direction,
          amount,
          balanceAfter,
          createdAt: new Date(at),
        });
    };

    record('DEPOSIT', '1000', '2026-10-30T10:00:00Z', { target: accountA })(
      accountA,
      'CREDIT',
      '1000',
    );
    record('DEPOSIT', '500', '2026-11-02T09:00:00Z', { target: accountB })(
      accountB,
      'CREDIT',
      '500',
    );
    const transfer = record('TRANSFER', '300', '2026-11-02T15:00:00Z', {
      source: accountA,
      target: accountB,
    });
    transfer(accountA, 'DEBIT', '700');
    transfer(accountB, 'CREDIT', '800');
    record('WITHDRAWAL', '100', '2026-11-10T12:00:00Z', { source: accountB })(
      accountB,
      'DEBIT',
      '700',
    );
    record('DEPOSIT', '50', '2026-11-10T13:00:00Z', { target: accountU })(accountU, 'CREDIT', '50');
    record(
      'WITHDRAWAL',
      '5000',
      '2026-11-11T08:00:00Z',
      { source: accountA },
      { status: 'FAILED', failureReason: 'INSUFFICIENT_BALANCE' },
    );
    record(
      'TRANSFER',
      '10',
      '2026-11-12T08:00:00Z',
      { source: accountA, target: accountU },
      { status: 'FAILED', failureReason: 'CURRENCY_MISMATCH' },
    );
    record('DEPOSIT', '20', '2026-11-12T09:00:00Z', { target: accountA }, { status: 'PENDING' });

    await prisma.transaction.createMany({ data: transactions });
    await prisma.ledgerEntry.createMany({ data: ledger });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('summary', () => {
    it('reports successful money in/out per currency, never mixing currencies', async () => {
      const body = await report('summary');

      expect(body.currencies).toEqual([
        {
          currency: 'TRY',
          totalIn: '1500.0000',
          totalOut: '100.0000',
          netFlow: '1400.0000',
          transferVolume: '300.0000',
          depositCount: 2,
          withdrawalCount: 1,
          transferCount: 1,
        },
        expect.objectContaining({ currency: 'USD', totalIn: '50.0000', depositCount: 1 }),
      ]);
    });

    it('respects the date range', async () => {
      const body = await report('summary?from=2026-11-01&to=2026-11-10');

      expect(body.currencies).toEqual([
        expect.objectContaining({
          currency: 'TRY',
          totalIn: '500.0000',
          totalOut: '0.0000',
          transferVolume: '300.0000',
        }),
      ]);
    });
  });

  describe('periodic', () => {
    const buckets = async (query: string) =>
      ((await report(`periodic?${query}`)).buckets as Record<string, unknown>[]).map(
        ({ periodStart, currency, totalIn, totalOut }) => [
          periodStart,
          currency,
          totalIn,
          totalOut,
        ],
      );

    it('groups by month and returns every currency in every month', async () => {
      expect(await buckets('period=monthly&to=2026-12-01')).toEqual([
        ['2026-10-01T00:00:00.000Z', 'TRY', '1000.0000', '0.0000'],
        ['2026-10-01T00:00:00.000Z', 'USD', '0.0000', '0.0000'],
        ['2026-11-01T00:00:00.000Z', 'TRY', '500.0000', '100.0000'],
        ['2026-11-01T00:00:00.000Z', 'USD', '50.0000', '0.0000'],
      ]);
    });

    it('groups by ISO week (starting Monday) within a range', async () => {
      expect(await buckets('period=weekly&from=2026-11-02&to=2026-11-16')).toEqual([
        ['2026-11-02T00:00:00.000Z', 'TRY', '500.0000', '0.0000'],
        ['2026-11-02T00:00:00.000Z', 'USD', '0.0000', '0.0000'],
        ['2026-11-09T00:00:00.000Z', 'TRY', '0.0000', '100.0000'],
        ['2026-11-09T00:00:00.000Z', 'USD', '50.0000', '0.0000'],
      ]);
    });

    it('fills days without movements with zeros', async () => {
      expect(await buckets('period=daily&from=2026-11-01&to=2026-11-04')).toEqual([
        ['2026-11-01T00:00:00.000Z', 'TRY', '0.0000', '0.0000'],
        ['2026-11-02T00:00:00.000Z', 'TRY', '500.0000', '0.0000'],
        ['2026-11-03T00:00:00.000Z', 'TRY', '0.0000', '0.0000'],
      ]);
    });

    it('refuses more periods than one report can hold', async () => {
      const res = await authorizedApi(app)
        .get('/api/v1/reports/periodic?period=daily&from=2025-01-01&to=2026-12-01')
        .expect(400);

      expect(res.body).toMatchObject({ errorCode: 'REPORT_RANGE_TOO_LARGE' });
    });

    it.each(['', 'period=yearly', 'period=daily&timezone=Europe/Berlin'])(
      'rejects a missing or unknown period or time zone (%s)',
      async (query) => {
        await authorizedApi(app).get(`/api/v1/reports/periodic?${query}`).expect(400);
      },
    );
  });

  describe('account movements', () => {
    it('reports all movements of an account from the ledger', async () => {
      expect(await report(`accounts/${accountA}`)).toMatchObject({
        openingBalance: '0.0000',
        totalIn: '1000.0000',
        totalOut: '300.0000',
        closingBalance: '700.0000',
        creditCount: 1,
        debitCount: 1,
      });
    });

    it('carries earlier movements into the opening balance', async () => {
      expect(await report(`accounts/${accountB}?from=2026-11-05`)).toMatchObject({
        openingBalance: '800.0000',
        totalIn: '0.0000',
        totalOut: '100.0000',
        closingBalance: '700.0000',
      });
    });

    it('returns 404 for an unknown account', async () => {
      await authorizedApi(app)
        .get('/api/v1/reports/accounts/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });
  });

  it('reports success vs. failure statistics', async () => {
    expect(await report('status-stats')).toMatchObject({
      total: 8,
      success: 5,
      failed: 2,
      pending: 1,
      successRate: 0.7143,
      failureRate: 0.2857,
      byType: [
        { type: 'DEPOSIT', success: 3, failed: 0, pending: 1 },
        { type: 'WITHDRAWAL', success: 1, failed: 1, pending: 0 },
        { type: 'TRANSFER', success: 1, failed: 1, pending: 0 },
      ],
      failureReasons: [
        { failureReason: 'CURRENCY_MISMATCH', count: 1 },
        { failureReason: 'INSUFFICIENT_BALANCE', count: 1 },
      ],
    });
  });

  describe('reconciliation', () => {
    it('detects balances that do not match the ledger', async () => {
      // The fixture above writes ledger lines directly, so the stored balances are still 0.
      expect(await report('reconciliation')).toMatchObject({
        balanced: false,
        currencies: [
          {
            currency: 'TRY',
            totalBalance: '0.0000',
            ledgerBalance: '1400.0000',
            difference: '-1400.0000',
            mismatchedAccounts: 2,
            balanced: false,
          },
          { currency: 'USD', difference: '-50.0000', mismatchedAccounts: 1, balanced: false },
        ],
      });
    });

    describe('after money moved through the API', () => {
      beforeAll(async () => {
        await resetDatabase(app.get(PrismaService));
        const lira = await openAccount(app, { initialBalance: '1000.00' });
        const otherLira = await openAccount(app, { initialBalance: '250.50' });
        const dollars = await openAccount(app, { currency: 'USD', initialBalance: '40' });
        const transfer = (sourceAccountId: string, targetAccountId: string, amount: string) =>
          authorizedApi(app)
            .post('/api/v1/transactions/transfers')
            .send({ sourceAccountId, targetAccountId, amount });

        await transfer(lira, otherLira, '300.25').expect(201);
        await transfer(otherLira, lira, '100').expect(201);
        // Rejected attempts are recorded as FAILED and must not leave ledger lines behind.
        await transfer(lira, otherLira, '5000').expect(422);
        await transfer(lira, dollars, '1').expect(422);
        await authorizedApi(app)
          .post('/api/v1/transactions/withdrawals')
          .send({ accountId: dollars, amount: '15.5' })
          .expect(201);
      });

      it('finds every balance equal to its ledger lines', async () => {
        expect(await report('reconciliation')).toMatchObject({
          balanced: true,
          currencies: [
            {
              currency: 'TRY',
              totalBalance: '1250.5000',
              ledgerBalance: '1250.5000',
              difference: '0.0000',
              mismatchedAccounts: 0,
              activeAccounts: 2,
              passiveAccounts: 0,
              balanced: true,
            },
            { currency: 'USD', totalBalance: '24.5000', difference: '0.0000', balanced: true },
          ],
        });
      });
    });
  });

  describe('periods in a time zone', () => {
    beforeAll(async () => {
      const prisma = app.get(PrismaService);
      await resetDatabase(prisma);
      const account = await openAccount(app);
      const deposit = (amount: string, at: string): Prisma.TransactionCreateManyInput => ({
        type: 'DEPOSIT',
        amount,
        currency: 'TRY',
        targetAccountId: account,
        status: 'SUCCESS',
        createdAt: new Date(at),
        completedAt: new Date(at),
      });
      // 23:30 UTC on the 10th is 02:30 on the 11th in Istanbul (UTC+3).
      await prisma.transaction.createMany({
        data: [deposit('100', '2026-11-10T23:30:00Z'), deposit('40', '2026-11-12T12:00:00Z')],
      });
    });

    const daily = async (query: string) =>
      ((await report(`periodic?period=daily&${query}`)).buckets as Record<string, string>[]).map(
        ({ periodStart, totalIn }) => [periodStart, totalIn],
      );

    it('puts a late-evening UTC movement on the next Istanbul day, and empty days as zeros', async () => {
      expect(
        await daily('timezone=Europe/Istanbul&from=2026-11-09T21:00:00Z&to=2026-11-12T21:00:00Z'),
      ).toEqual([
        ['2026-11-09T21:00:00.000Z', '0.0000'],
        ['2026-11-10T21:00:00.000Z', '100.0000'],
        ['2026-11-11T21:00:00.000Z', '40.0000'],
      ]);
    });

    it('keeps UTC days by default', async () => {
      expect(await daily('from=2026-11-10&to=2026-11-13')).toEqual([
        ['2026-11-10T00:00:00.000Z', '100.0000'],
        ['2026-11-11T00:00:00.000Z', '0.0000'],
        ['2026-11-12T00:00:00.000Z', '40.0000'],
      ]);
    });

    it('starts an open range at the first movement and reports the time zone used', async () => {
      const body = await report(
        'periodic?period=daily&timezone=Europe/Istanbul&to=2026-11-12T21:00:00Z',
      );

      expect(body).toMatchObject({ timezone: 'Europe/Istanbul' });
      expect((body.buckets as unknown[]).length).toBe(2);
    });
  });
});
