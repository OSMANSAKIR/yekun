import { PrismaClient } from '@prisma/client';

/** The operator every authorizedApi() request runs as; audit columns reference it. */
export const E2E_USER = { id: '00000000-0000-4000-8000-0000000000e2', username: 'e2e' };

/**
 * TRUNCATE is a table-level operation, so the row-level append-only triggers do not block test cleanup.
 * The e2e operator is recreated because performed_by and changed_by are foreign keys to users.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE account_status_history, ledger_entries, transactions, accounts, customers, users RESTART IDENTITY CASCADE',
  );
  await prisma.user.create({ data: { ...E2E_USER, passwordHash: 'not-a-login-account' } });
}
