import { Injectable } from '@nestjs/common';
import { EntryDirection, Prisma, Transaction, TransactionStatus } from '@prisma/client';
import { MONEY_SCALE } from '../common/money/money';
import { isUniqueViolation } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { withTransactionRetry } from '../prisma/transaction-retry';
import { legsOf } from './settlement-rules';
import { LockedAccount, MoneyMovementRequest } from './transaction.types';

/**
 * READ COMMITTED is enough because every row we decide on is locked first.
 * maxWait covers waiting for a pooled connection under bursts; timeout bounds lock waits.
 */
const SETTLEMENT_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  maxWait: 10_000,
  timeout: 10_000,
};

export type NewTransaction = MoneyMovementRequest & { currency: string };

@Injectable()
export class TransactionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null> {
    return this.prisma.transaction.findUnique({ where: { idempotencyKey } });
  }

  /** Returns null when the idempotency key is already taken (a concurrent duplicate won the race). */
  async createPending(data: NewTransaction): Promise<Transaction | null> {
    try {
      return await this.prisma.transaction.create({
        data: {
          type: data.type,
          amount: data.amount,
          currency: data.currency,
          sourceAccountId: data.sourceAccountId,
          targetAccountId: data.targetAccountId,
          idempotencyKey: data.idempotencyKey,
          performedBy: data.performedBy,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Moves the money of a PENDING transaction atomically: lock rows, let the caller verify the
   * business rules on the locked state, update balances, write ledger lines, mark SUCCESS.
   * Any exception (including a rule violation) rolls everything back.
   */
  settle(
    transaction: Transaction,
    verify: (lockedAccounts: LockedAccount[]) => void,
  ): Promise<Transaction> {
    return withTransactionRetry(() =>
      this.prisma.$transaction(async (tx) => {
        verify(
          await this.lockAccounts(
            tx,
            legsOf(transaction).map((leg) => leg.accountId),
          ),
        );
        for (const leg of legsOf(transaction)) {
          await this.postLedgerEntry(tx, transaction, leg.accountId, leg.direction);
        }
        return tx.transaction.update({
          where: { id: transaction.id },
          data: { status: TransactionStatus.SUCCESS, completedAt: new Date() },
        });
      }, SETTLEMENT_OPTIONS),
    );
  }

  /**
   * Only a PENDING transaction can fail; if it already settled, this is a no-op. The failed attempt
   * keeps the performed_by written on insert (the update trigger forbids changing it).
   */
  async markFailed(id: string, failureReason: string): Promise<void> {
    await this.prisma.transaction.updateMany({
      where: { id, status: TransactionStatus.PENDING },
      data: { status: TransactionStatus.FAILED, failureReason, completedAt: new Date() },
    });
  }

  /**
   * Rows are locked in ascending id order, so two transfers touching the same accounts in opposite
   * directions queue up instead of deadlocking. FOR NO KEY UPDATE (the lock an UPDATE of non-key
   * columns takes anyway) still serializes balance changes, but unlike FOR UPDATE it does not block
   * the FK checks of concurrent inserts that merely reference these accounts.
   */
  private lockAccounts(tx: Prisma.TransactionClient, ids: string[]): Promise<LockedAccount[]> {
    return tx.$queryRaw<LockedAccount[]>`
      SELECT id, currency, balance, status
      FROM accounts
      WHERE id = ANY(${ids}::uuid[])
      ORDER BY id
      FOR NO KEY UPDATE`;
  }

  /**
   * Balance change and its ledger line in one statement, so balance_after is exactly the new balance.
   * clock_timestamp() (not now(), the transaction start) stamps the moment the money actually moved,
   * i.e. after the row lock was acquired.
   */
  private async postLedgerEntry(
    tx: Prisma.TransactionClient,
    transaction: Transaction,
    accountId: string,
    direction: EntryDirection,
  ): Promise<void> {
    const amount = transaction.amount.toFixed(MONEY_SCALE);
    const delta = direction === EntryDirection.CREDIT ? amount : `-${amount}`;
    await tx.$executeRaw`
      WITH updated AS (
        UPDATE accounts
        SET balance = balance + ${delta}::numeric, updated_at = now()
        WHERE id = ${accountId}::uuid
        RETURNING id, balance
      )
      INSERT INTO ledger_entries (transaction_id, account_id, direction, amount, balance_after, created_at)
      SELECT ${transaction.id}::uuid, id, ${direction}::"EntryDirection", ${amount}::numeric, balance,
             clock_timestamp()
      FROM updated`;
  }
}
