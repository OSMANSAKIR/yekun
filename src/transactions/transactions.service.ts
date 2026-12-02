import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Transaction, TransactionStatus, TransactionType } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import {
  DuplicateRequestException,
  IdempotencyKeyReusedException,
  SameAccountTransferException,
  TransactionRejectedException,
} from './exceptions/transaction.exceptions';
import { assertSettleable } from './settlement-rules';
import { MoneyMovementRequest, TransactionResult } from './transaction.types';
import { TransactionsRepository } from './transactions.repository';

/** Stored as failure_reason when settlement failed for a technical (non-business) reason. */
const PROCESSING_ERROR = 'PROCESSING_ERROR';

interface Operation {
  amount: Prisma.Decimal;
  idempotencyKey?: string;
  performedBy: string;
}

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);

  constructor(
    private readonly transactions: TransactionsRepository,
    private readonly accountsService: AccountsService,
  ) {}

  deposit(operation: Operation & { accountId: string }): Promise<TransactionResult> {
    return this.execute({
      ...operation,
      type: TransactionType.DEPOSIT,
      sourceAccountId: null,
      targetAccountId: operation.accountId,
    });
  }

  withdraw(operation: Operation & { accountId: string }): Promise<TransactionResult> {
    return this.execute({
      ...operation,
      type: TransactionType.WITHDRAWAL,
      sourceAccountId: operation.accountId,
      targetAccountId: null,
    });
  }

  transfer(
    operation: Operation & { sourceAccountId: string; targetAccountId: string },
  ): Promise<TransactionResult> {
    if (operation.sourceAccountId === operation.targetAccountId) {
      throw new SameAccountTransferException();
    }
    return this.execute({ ...operation, type: TransactionType.TRANSFER });
  }

  /**
   * 1. Replay if the Idempotency-Key was seen before.
   * 2. Record the attempt as PENDING (this also claims the key; the unique index is the final guard).
   * 3. Settle atomically, or mark the attempt FAILED in a separate statement after the rollback.
   */
  private async execute(request: MoneyMovementRequest): Promise<TransactionResult> {
    const previous = await this.findPrevious(request.idempotencyKey);
    if (previous) {
      return this.replay(previous, request);
    }

    const currency = await this.resolveCurrency(request);
    const pending = await this.transactions.createPending({ ...request, currency });
    if (!pending) {
      // A concurrent request with the same key inserted first.
      return this.replay((await this.findPrevious(request.idempotencyKey))!, request);
    }
    return { transaction: await this.settle(pending), replayed: false };
  }

  private async settle(pending: Transaction): Promise<Transaction> {
    try {
      const settled = await this.transactions.settle(pending, (lockedAccounts) =>
        assertSettleable(pending, lockedAccounts),
      );
      this.logger.log(
        { referenceNo: settled.referenceNo, type: settled.type, amount: settled.amount.toFixed() },
        'Transaction succeeded',
      );
      return settled;
    } catch (error) {
      const failureReason =
        error instanceof TransactionRejectedException ? error.errorCode : PROCESSING_ERROR;
      await this.transactions.markFailed(pending.id, failureReason);
      this.logger.warn({ referenceNo: pending.referenceNo, failureReason }, 'Transaction failed');
      throw error;
    }
  }

  /** Same key + same payload returns the original outcome; a different payload is a client bug. */
  private replay(previous: Transaction, request: MoneyMovementRequest): TransactionResult {
    const samePayload =
      previous.type === request.type &&
      previous.amount.equals(request.amount) &&
      previous.sourceAccountId === request.sourceAccountId &&
      previous.targetAccountId === request.targetAccountId;
    if (!samePayload) {
      throw new IdempotencyKeyReusedException();
    }
    if (previous.status === TransactionStatus.PENDING) {
      throw new DuplicateRequestException();
    }
    if (previous.status === TransactionStatus.FAILED) {
      throw new TransactionRejectedException(
        previous.failureReason ?? PROCESSING_ERROR,
        `The original request ${previous.referenceNo} with this Idempotency-Key failed`,
      );
    }
    return { transaction: previous, replayed: true };
  }

  private findPrevious(idempotencyKey: string | undefined): Promise<Transaction | null> {
    return idempotencyKey
      ? this.transactions.findByIdempotencyKey(idempotencyKey)
      : Promise.resolve(null);
  }

  /**
   * Fails fast with ACCOUNT_NOT_FOUND (not recorded: the FK cannot reference a missing account) and
   * takes the currency from the source account (or the target of a deposit). An account's currency
   * never changes, so reading it without a lock is safe; the rest is re-checked under lock.
   */
  private async resolveCurrency(request: MoneyMovementRequest): Promise<string> {
    const accountIds = [request.sourceAccountId, request.targetAccountId].filter(
      (id): id is string => id !== null,
    );
    const accounts = await Promise.all(accountIds.map((id) => this.accountsService.getById(id)));
    return accounts[0].currency;
  }
}
