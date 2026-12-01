import { PrismaClient } from '@prisma/client';
import { resetDatabase } from './setup/database';

describe('Database guards (e2e)', () => {
  const prisma = new PrismaClient();
  let sourceId: string;
  let targetId: string;

  beforeAll(async () => {
    await resetDatabase(prisma);
    const customer = await prisma.customer.create({
      data: { name: 'Guard Test', email: 'guard@example.com', nationalId: '12345678901' },
    });
    const [source, target] = await Promise.all(
      ['TR000000000000000000000001', 'TR000000000000000000000002'].map((accountNumber) =>
        prisma.account.create({
          data: { accountNumber, customerId: customer.id, currency: 'TRY', balance: 100 },
        }),
      ),
    );
    sourceId = source.id;
    targetId = target.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const createTransfer = (status: 'PENDING' | 'SUCCESS') =>
    prisma.transaction.create({
      data: {
        type: 'TRANSFER',
        status,
        amount: 10,
        currency: 'TRY',
        sourceAccountId: sourceId,
        targetAccountId: targetId,
        completedAt: status === 'SUCCESS' ? new Date() : null,
      },
    });

  it('generates a unique, human-readable reference number', async () => {
    const transaction = await createTransfer('SUCCESS');

    expect(transaction.referenceNo).toMatch(/^TRX-\d{8}-\d{8}$/);
  });

  it('rejects deleting a transaction', async () => {
    const { id } = await createTransfer('SUCCESS');

    await expect(
      prisma.$executeRaw`DELETE FROM transactions WHERE id = ${id}::uuid`,
    ).rejects.toThrow(/append-only/);
  });

  it('rejects modifying a finalized transaction', async () => {
    const { id } = await createTransfer('SUCCESS');

    await expect(
      prisma.$executeRaw`UPDATE transactions SET status = 'FAILED', failure_reason = 'X' WHERE id = ${id}::uuid`,
    ).rejects.toThrow(/cannot be modified/);
  });

  it('allows completing a pending transaction but not changing its amount', async () => {
    const { id } = await createTransfer('PENDING');

    await expect(
      prisma.$executeRaw`UPDATE transactions SET amount = 99 WHERE id = ${id}::uuid`,
    ).rejects.toThrow(/Only status, failure_reason and completed_at/);
    await expect(
      prisma.$executeRaw`UPDATE transactions SET status = 'SUCCESS', completed_at = now() WHERE id = ${id}::uuid`,
    ).resolves.toBe(1);
  });

  it('rejects changing or deleting ledger entries', async () => {
    const { id: transactionId } = await createTransfer('SUCCESS');
    const entry = await prisma.ledgerEntry.create({
      data: {
        transactionId,
        accountId: sourceId,
        direction: 'DEBIT',
        amount: 10,
        balanceAfter: 90,
      },
    });

    await expect(
      prisma.$executeRaw`UPDATE ledger_entries SET amount = 1 WHERE id = ${entry.id}::uuid`,
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRaw`DELETE FROM ledger_entries WHERE id = ${entry.id}::uuid`,
    ).rejects.toThrow(/append-only/);
  });

  it('rejects a negative balance', async () => {
    await expect(
      prisma.$executeRaw`UPDATE accounts SET balance = balance - 1000 WHERE id = ${sourceId}::uuid`,
    ).rejects.toThrow(/accounts_balance_non_negative/);
  });

  it('rejects a transfer whose source and target are the same account', async () => {
    await expect(
      prisma.$executeRaw`
        INSERT INTO transactions (type, status, amount, currency, source_account_id, target_account_id, completed_at)
        VALUES ('TRANSFER', 'SUCCESS', 1, 'TRY', ${sourceId}::uuid, ${sourceId}::uuid, now())`,
    ).rejects.toThrow(/transactions_accounts_match_type/);
  });
});
