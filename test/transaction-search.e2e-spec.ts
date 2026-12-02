import { INestApplication } from '@nestjs/common';
import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { App } from 'supertest/types';
import { PrismaService } from '../src/prisma/prisma.service';
import { E2E_USER, resetDatabase } from './setup/database';
import { openAccount } from './setup/fixtures';
import { authorizedApi, createTestApp } from './setup/test-app';

interface Item {
  referenceNo: string;
  source: { id: string; customerName: string } | null;
  target: { id: string; customerName: string } | null;
  performedBy: { id: string; username: string } | null;
}

interface Page {
  items: Item[];
  totalItems: number;
}

describe('System-wide transaction search (e2e)', () => {
  let app: INestApplication<App>;
  let lira: string;
  let otherLira: string;
  let dollars: string;
  const search = async (query = '') => {
    const res = await authorizedApi(app).get(`/api/v1/transactions${query}`).expect(200);
    return res.body as Page;
  };
  const references = (page: Page) => page.items.map((item) => item.referenceNo);
  const ref = (n: number) => `TRX-20261100-0000000${n}`;

  /**
   *   1  10-05 DEPOSIT     1000 TRY -> lira                     SUCCESS
   *   2  11-03 TRANSFER     200 TRY lira -> otherLira           SUCCESS
   *   3  11-10 DEPOSIT       50 USD -> dollars (by e2e user)    SUCCESS
   *   4  11-20 WITHDRAWAL  5000 TRY <- lira                     FAILED INSUFFICIENT_BALANCE
   *   5  11-21 TRANSFER      10 TRY lira -> dollars             FAILED CURRENCY_MISMATCH
   */
  beforeAll(async () => {
    app = await createTestApp();
    const prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    lira = await openAccount(app);
    otherLira = await openAccount(app);
    dollars = await openAccount(app, { currency: 'USD' });

    const row = (
      n: number,
      type: TransactionType,
      amount: string,
      currency: string,
      at: string,
      accounts: { source?: string; target?: string },
      extra: Partial<Prisma.TransactionCreateManyInput> = {},
    ): Prisma.TransactionCreateManyInput => ({
      referenceNo: ref(n),
      type,
      amount,
      currency,
      sourceAccountId: accounts.source ?? null,
      targetAccountId: accounts.target ?? null,
      status: extra.failureReason ? TransactionStatus.FAILED : TransactionStatus.SUCCESS,
      createdAt: new Date(at),
      completedAt: new Date(at),
      ...extra,
    });
    await prisma.transaction.createMany({
      data: [
        row(1, 'DEPOSIT', '1000', 'TRY', '2026-10-05T10:00:00Z', { target: lira }),
        row(2, 'TRANSFER', '200', 'TRY', '2026-11-03T10:00:00Z', {
          source: lira,
          target: otherLira,
        }),
        row(
          3,
          'DEPOSIT',
          '50',
          'USD',
          '2026-11-10T10:00:00Z',
          { target: dollars },
          { performedBy: E2E_USER.id },
        ),
        row(
          4,
          'WITHDRAWAL',
          '5000',
          'TRY',
          '2026-11-20T10:00:00Z',
          { source: lira },
          { failureReason: 'INSUFFICIENT_BALANCE' },
        ),
        row(
          5,
          'TRANSFER',
          '10',
          'TRY',
          '2026-11-21T10:00:00Z',
          { source: lira, target: dollars },
          { failureReason: 'CURRENCY_MISMATCH' },
        ),
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists every account newest first, with both parties and the operator', async () => {
    const page = await search();

    expect(page.totalItems).toBe(5);
    expect(references(page)).toEqual([ref(5), ref(4), ref(3), ref(2), ref(1)]);
    expect(page.items[0]).toMatchObject({
      source: { id: lira, customerName: expect.any(String) as string },
      target: { id: dollars },
      performedBy: null,
    });
    expect(page.items[0].source).not.toHaveProperty('nationalId');
    expect(page.items[2].performedBy).toEqual(E2E_USER);
  });

  it.each([
    ['?status=FAILED', [5, 4]],
    ['?status=FAILED&type=TRANSFER', [5]],
    ['?currency=USD', [3]],
    ['?type=DEPOSIT&sort=amount,asc', [3, 1]],
    ['?from=2026-11-01&to=2026-11-15&minAmount=100', [2]],
    ['?status=SUCCESS&currency=TRY&maxAmount=500', [2]],
  ])('combines filters: %s', async (query, expected) => {
    expect(references(await search(query))).toEqual(expected.map(ref));
  });

  it('finds a transaction by its exact reference number', async () => {
    expect(references(await search(`?referenceNo=${ref(2)}`))).toEqual([ref(2)]);
    expect(await search('?referenceNo=TRX-20990101-00000001')).toMatchObject({ totalItems: 0 });
  });

  it('pages with a stable order', async () => {
    const second = await search('?sort=amount,desc&page=2&size=2');

    expect(references(second)).toEqual([ref(2), ref(3)]);
    expect(second.totalItems).toBe(5);
  });

  it.each([
    ['a page size above the cap', '?size=101'],
    ['an unknown sort field', '?sort=status,desc'],
    ['a malformed reference number', '?referenceNo=TRX-1'],
    ['an invalid currency', '?currency=XX'],
    ['an unknown status', '?status=DONE'],
    ['an inverted date range', '?from=2026-11-10&to=2026-11-01'],
  ])('rejects %s with 400', async (_case, query) => {
    const res = await authorizedApi(app).get(`/api/v1/transactions${query}`).expect(400);

    expect(res.body).toMatchObject({ errorCode: 'VALIDATION_ERROR' });
  });
});
