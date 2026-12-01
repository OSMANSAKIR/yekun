import { AccountStatus, EntryDirection, Transaction } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import {
  AccountNotActiveException,
  CurrencyMismatchException,
  InsufficientBalanceException,
} from './exceptions/transaction.exceptions';
import { Leg, LockedAccount } from './transaction.types';

/** Debit legs first, so ledger lines of a transfer read "money left A, then arrived at B". */
export function legsOf(
  transaction: Pick<Transaction, 'sourceAccountId' | 'targetAccountId'>,
): Leg[] {
  const legs: Leg[] = [];
  if (transaction.sourceAccountId) {
    legs.push({ accountId: transaction.sourceAccountId, direction: EntryDirection.DEBIT });
  }
  if (transaction.targetAccountId) {
    legs.push({ accountId: transaction.targetAccountId, direction: EntryDirection.CREDIT });
  }
  return legs;
}

/**
 * Business rules evaluated on freshly locked rows, so nothing can change between check and write.
 * Pure function: no I/O, trivially unit-testable.
 */
export function assertSettleable(
  transaction: Pick<Transaction, 'amount' | 'currency' | 'sourceAccountId' | 'targetAccountId'>,
  lockedAccounts: LockedAccount[],
): void {
  for (const leg of legsOf(transaction)) {
    const account = lockedAccounts.find(({ id }) => id === leg.accountId);
    if (!account) {
      throw new ResourceNotFoundException('Account', leg.accountId);
    }
    if (account.status !== AccountStatus.ACTIVE) {
      throw new AccountNotActiveException(account.id);
    }
    if (account.currency !== transaction.currency) {
      throw new CurrencyMismatchException(account.id, transaction.currency, account.currency);
    }
    if (leg.direction === EntryDirection.DEBIT && account.balance.lessThan(transaction.amount)) {
      throw new InsufficientBalanceException(account.id);
    }
  }
}
