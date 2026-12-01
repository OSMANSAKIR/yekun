import { Prisma } from '@prisma/client';

/** PostgreSQL serialization_failure and deadlock_detected: safe to retry the whole transaction. */
const RETRYABLE_POSTGRES_CODES = new Set(['40001', '40P01']);

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export function isRetryableTransactionError(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  // P2034: Prisma's own "write conflict or deadlock"; P2010: a raw query failed with a Postgres code.
  return (
    error.code === 'P2034' ||
    (error.code === 'P2010' && RETRYABLE_POSTGRES_CODES.has(String(error.meta?.code)))
  );
}
