import { Prisma, TransactionType } from '@prisma/client';

export interface ReportRange {
  from?: Date;
  to?: Date;
}

export type PeriodUnit = 'day' | 'week' | 'month';

export interface PeriodicQuery {
  unit: PeriodUnit;
  /** A whitelisted IANA zone; periods are its calendar days, weeks and months. */
  timezone: string;
  range: ReportRange;
}

/** Successful money flows of one currency (optionally within one period). */
export interface CurrencyFlowRow {
  currency: string;
  totalIn: Prisma.Decimal;
  totalOut: Prisma.Decimal;
  transferVolume: Prisma.Decimal;
  depositCount: number;
  withdrawalCount: number;
  transferCount: number;
}

export interface PeriodFlowRow extends CurrencyFlowRow {
  periodStart: Date;
}

export interface AccountMovementRow {
  openingBalance: Prisma.Decimal;
  totalIn: Prisma.Decimal;
  totalOut: Prisma.Decimal;
  creditCount: number;
  debitCount: number;
}

export interface StatusCountsRow {
  type: TransactionType;
  success: number;
  failed: number;
  pending: number;
}

export interface FailureReasonRow {
  failureReason: string;
  count: number;
}

/** Stored balances of one currency compared with the balances rebuilt from the ledger. */
export interface ReconciliationRow {
  currency: string;
  totalBalance: Prisma.Decimal;
  ledgerBalance: Prisma.Decimal;
  difference: Prisma.Decimal;
  mismatchedAccounts: number;
  activeAccounts: number;
  passiveAccounts: number;
}

export interface CurrencyReconciliation extends ReconciliationRow {
  balanced: boolean;
}
