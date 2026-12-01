import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { EntryDirection, Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { openAccount } from './setup/fixtures';
import { createTestApp } from './setup/test-app';

describe('Reports (e2e)', () => {
  let app: INestApplication<App>;
  let accountA: string;
  let accountB: string;
  const report = async (path: string) => {
    const res = await request(app.getHttpServer()).get(`/api/v1/reports/${path}`).expect(200);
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

    it('groups by month', async () => {
      expect(await buckets('period=monthly')).toEqual([
        ['2026-10-01T00:00:00.000Z', 'TRY', '1000.0000', '0.0000'],
        ['2026-11-01T00:00:00.000Z', 'TRY', '500.0000', '100.0000'],
        ['2026-11-01T00:00:00.000Z', 'USD', '50.0000', '0.0000'],
      ]);
    });

    it('groups by ISO week (starting Monday) within a range', async () => {
      expect(await buckets('period=weekly&from=2026-11-01')).toEqual([
        ['2026-11-02T00:00:00.000Z', 'TRY', '500.0000', '0.0000'],
        ['2026-11-09T00:00:00.000Z', 'TRY', '0.0000', '100.0000'],
        ['2026-11-09T00:00:00.000Z', 'USD', '50.0000', '0.0000'],
      ]);
    });

    it('groups by day and omits empty days', async () => {
      expect(await buckets('period=daily')).toHaveLength(4);
    });

    it.each(['', 'period=yearly'])('rejects a missing or unknown period (%s)', async (query) => {
      await request(app.getHttpServer()).get(`/api/v1/reports/periodic?${query}`).expect(400);
    });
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
      await request(app.getHttpServer())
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
});
