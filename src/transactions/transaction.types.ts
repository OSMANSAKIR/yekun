import {
  AccountStatus,
  EntryDirection,
  Prisma,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '@prisma/client';

export interface MoneyMovementRequest {
  type: TransactionType;
  amount: Prisma.Decimal;
  sourceAccountId: string | null;
  targetAccountId: string | null;
  idempotencyKey?: string;
  /** Id of the operator (JWT subject) who requested the movement. */
  performedBy: string;
}

export interface TransactionResult {
  transaction: Transaction;
  /** True when an earlier result was returned for a repeated Idempotency-Key. */
  replayed: boolean;
}

/** An account row read with a row lock inside the settlement transaction. */
export interface LockedAccount {
  id: string;
  currency: string;
  balance: Prisma.Decimal;
  status: AccountStatus;
}

/** One side of a money movement: the source is debited, the target is credited. */
export interface Leg {
  accountId: string;
  direction: EntryDirection;
}

export interface TransactionHistoryFilter {
  status?: TransactionStatus;
  currency?: string;
  referenceNo?: string;
  from?: Date;
  to?: Date;
  type?: TransactionType;
  minAmount?: string;
  maxAmount?: string;
  sortBy: 'createdAt' | 'amount';
  sortDirection: Prisma.SortOrder;
}

const PARTY = { select: { id: true, accountNumber: true, customer: { select: { name: true } } } };

/** What a list row needs besides the transaction: both accounts' owners and the operator. */
export const LIST_INCLUDE = {
  sourceAccount: PARTY,
  targetAccount: PARTY,
  performer: { select: { id: true, username: true } },
} satisfies Prisma.TransactionInclude;

export type TransactionListItem = Prisma.TransactionGetPayload<{ include: typeof LIST_INCLUDE }>;

/** A row of one account's history: also that account's ledger line (none for a failed attempt). */
export type AccountHistoryItem = Prisma.TransactionGetPayload<{
  include: typeof LIST_INCLUDE & { ledgerEntries: { select: { balanceAfter: true } } };
}>;

export type TransactionWithLedger = Prisma.TransactionGetPayload<{
  include: { ledgerEntries: true; performer: { select: { id: true; username: true } } };
}>;
