import { randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { isRetryableTransactionError } from './prisma-errors';

export const MAX_TRANSACTION_ATTEMPTS = 3;

/**
 * Re-runs a whole database transaction when Postgres aborted it because of a deadlock or
 * serialization failure. Bounded, with a small jittered backoff so retries do not collide again.
 */
export async function withTransactionRetry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= MAX_TRANSACTION_ATTEMPTS || !isRetryableTransactionError(error)) {
        throw error;
      }
      await sleep(attempt * 20 + randomInt(20));
    }
  }
}
