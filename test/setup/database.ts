import { PrismaClient } from '@prisma/client';

/** TRUNCATE is a table-level operation, so the row-level append-only triggers do not block test cleanup. */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE ledger_entries, transactions, accounts, customers, users RESTART IDENTITY CASCADE',
  );
}
