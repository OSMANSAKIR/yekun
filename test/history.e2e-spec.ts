import { INestApplication } from '@nestjs/common';
import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { openAccount } from './setup/fixtures';
import { authorizedApi, createTestApp } from './setup/test-app';

interface Page {
  items: { amount: string; type: string; createdAt: string }[];
  totalItems: number;
  totalPages: number;
}

describe('Transaction history (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let accountA: string;
  let accountB: string;
  const api = () => authorizedApi(app);
  const history = async (query = '') => {
    const res = await api().get(`/api/v1/accounts/${accountA}/transactions${query}`).expect(200);
    return res.body as Page;
  };
  const amounts = (page: Page) => page.items.map((item) => item.amount);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    accountA = await openAccount(app);
    accountB = await openAccount(app);

    const row = (
      type: TransactionType,
      amount: string,
      createdAt: string,
      accounts: { source?: string; target?: string },
      failureReason?: string,
    ): Prisma.TransactionCreateManyInput => ({
      type,
      amount,
      currency: 'TRY',
      sourceAccountId: accounts.source ?? null,
      targetAccountId: accounts.target ?? null,
      status: failureReason ? TransactionStatus.FAILED : TransactionStatus.SUCCESS,
      failureReason,
      createdAt: new Date(createdAt),
      completedAt: new Date(createdAt),
    });
    await prisma.transaction.createMany({
      data: [
        row('DEPOSIT', '1000', '2026-10-05T10:00:00Z', { target: accountA }),
        row('WITHDRAWAL', '50', '2026-10-20T10:00:00Z', { source: accountA }),
        row('TRANSFER', '200', '2026-11-03T10:00:00Z', { source: accountA, target: accountB }),
        row('TRANSFER', '75.5', '2026-11-15T10:00:00Z', { source: accountB, target: accountA }),
        row(
          'WITHDRAWAL',
          '5000',
          '2026-11-20T10:00:00Z',
          { source: accountA },
          'INSUFFICIENT_BALANCE',
        ),
        row('DEPOSIT', '10', '2026-11-21T10:00:00Z', { target: accountB }),
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists incoming, outgoing and failed transactions of the account, newest first', async () => {
    const page = await history();

    expect(page.totalItems).toBe(5);
    expect(amounts(page)).toEqual(['5000.0000', '75.5000', '200.0000', '50.0000', '1000.0000']);
  });

  it('filters by a half-open date range [from, to)', async () => {
    const page = await history('?from=2026-11-01&to=2026-11-15T10:00:00Z');

    expect(amounts(page)).toEqual(['200.0000']);
  });

  it('filters by type in both directions', async () => {
    const page = await history('?type=TRANSFER');

    expect(amounts(page)).toEqual(['75.5000', '200.0000']);
  });

  it('filters by an inclusive amount range', async () => {
    const page = await history('?minAmount=75.5&maxAmount=1000&sort=amount,desc');

    expect(amounts(page)).toEqual(['1000.0000', '200.0000', '75.5000']);
  });

  it('sorts and paginates', async () => {
    const page = await history('?sort=amount,asc&size=2&page=2');

    expect(amounts(page)).toEqual(['200.0000', '1000.0000']);
    expect(page).toMatchObject({ totalItems: 5, totalPages: 3 });
  });

  it.each([
    ['an inverted date range', '?from=2026-12-01&to=2026-11-01'],
    ['a non-whitelisted sort field', '?sort=status,desc'],
    ['an oversized page', '?size=101'],
    ['an unknown filter', '?accountId=x'],
  ])('rejects %s', async (_case, query) => {
    const res = await api().get(`/api/v1/accounts/${accountA}/transactions${query}`).expect(400);

    expect(res.body).toMatchObject({ errorCode: 'VALIDATION_ERROR' });
  });

  it('returns 404 for the history of an unknown account', async () => {
    await api()
      .get('/api/v1/accounts/00000000-0000-4000-8000-000000000000/transactions')
      .expect(404);
  });

  describe('transaction detail', () => {
    it('shows a transfer with its debit and credit ledger lines', async () => {
      const source = await openAccount(app, { initialBalance: '100' });
      const target = await openAccount(app);
      const transfer = await api()
        .post('/api/v1/transactions/transfers')
        .send({ sourceAccountId: source, targetAccountId: target, amount: '40' })
        .expect(201);

      const res = await api()
        .get(`/api/v1/transactions/${(transfer.body as { id: string }).id}`)
        .expect(200);

      expect(res.body).toMatchObject({
        type: 'TRANSFER',
        status: 'SUCCESS',
        ledgerEntries: [
          { accountId: source, direction: 'DEBIT', amount: '40.0000', balanceAfter: '60.0000' },
          { accountId: target, direction: 'CREDIT', amount: '40.0000', balanceAfter: '40.0000' },
        ],
      });
    });

    it('shows a failed attempt with its reason and no ledger lines', async () => {
      const failed = await prisma.transaction.findFirstOrThrow({ where: { status: 'FAILED' } });

      const res = await api().get(`/api/v1/transactions/${failed.id}`).expect(200);

      expect(res.body).toMatchObject({
        status: 'FAILED',
        failureReason: 'INSUFFICIENT_BALANCE',
        ledgerEntries: [],
      });
    });

    it('returns 404 for an unknown transaction', async () => {
      const res = await api()
        .get('/api/v1/transactions/00000000-0000-4000-8000-000000000000')
        .expect(404);

      expect(res.body).toMatchObject({ errorCode: 'TRANSACTION_NOT_FOUND' });
    });
  });

  describe('balance after each movement', () => {
    it("shows this account's balance after every movement, and none for a failed attempt", async () => {
      const account = await openAccount(app);
      const other = await openAccount(app, { initialBalance: '10' });
      const post = (path: string, body: object, status: number) =>
        api().post(`/api/v1/transactions/${path}`).send(body).expect(status);
      const transfer = (sourceAccountId: string, targetAccountId: string, amount: string) =>
        post('transfers', { sourceAccountId, targetAccountId, amount }, 201);

      await post('deposits', { accountId: account, amount: '100' }, 201);
      await post('withdrawals', { accountId: account, amount: '30.25' }, 201);
      await transfer(account, other, '20');
      await transfer(other, account, '5.5');
      await post('withdrawals', { accountId: account, amount: '1000' }, 422);

      const res = await api().get(`/api/v1/accounts/${account}/transactions`).expect(200);
      const rows = (res.body as { items: { type: string; balanceAfter: string | null }[] }).items;

      expect(rows.map(({ type, balanceAfter }) => [type, balanceAfter])).toEqual([
        ['WITHDRAWAL', null],
        ['TRANSFER', '55.2500'],
        ['TRANSFER', '49.7500'],
        ['WITHDRAWAL', '69.7500'],
        ['DEPOSIT', '100.0000'],
      ]);
    });
  });
});
