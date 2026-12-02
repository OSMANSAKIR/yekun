export type AccountStatus = 'ACTIVE' | 'PASSIVE';
export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER';
export type TransactionStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  nationalId: string;
  phone: string | null;
  createdAt: string;
}

export interface Account {
  id: string;
  accountNumber: string;
  customerId: string;
  currency: string;
  /** Decimal string, e.g. "7500.0000" — never parsed into a JS number. */
  balance: string;
  status: AccountStatus;
  createdAt: string;
}

export interface Transaction {
  id: string;
  referenceNo: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: string;
  currency: string;
  sourceAccountId: string | null;
  targetAccountId: string | null;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
}

/** An account found by its number: enough to recognise the payee, no balance. */
export interface AccountLookup {
  id: string;
  accountNumber: string;
  currency: string;
  status: AccountStatus;
  customerName: string;
}

export interface AccountParty {
  id: string;
  accountNumber: string;
  customerName: string;
}

/** A transaction as lists show it: with both parties and the operator. */
export interface TransactionListItem extends Transaction {
  source: AccountParty | null;
  target: AccountParty | null;
  performedBy: UserSummary | null;
}

/** A row of one account's history: plus that account's balance right after the movement. */
export interface AccountTransaction extends TransactionListItem {
  /** null for a failed attempt, which moved no money. */
  balanceAfter: string | null;
}

export interface LedgerEntry {
  accountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  balanceAfter: string;
}

export interface UserSummary {
  id: string;
  username: string;
}

export interface TransactionDetail extends Transaction {
  ledgerEntries: LedgerEntry[];
  /** null for seeded history, which no operator performed. */
  performedBy: UserSummary | null;
}

export interface AccountStatusChange {
  id: string;
  oldStatus: AccountStatus;
  newStatus: AccountStatus;
  changedBy: UserSummary;
  changedAt: string;
}

export interface CurrencyFlow {
  currency: string;
  totalIn: string;
  totalOut: string;
  netFlow: string;
  transferVolume: string;
  depositCount: number;
  withdrawalCount: number;
  transferCount: number;
}

export interface SummaryReport {
  currencies: CurrencyFlow[];
}

export interface PeriodicReport {
  period: 'daily' | 'weekly' | 'monthly';
  timezone: string;
  buckets: (CurrencyFlow & { periodStart: string })[];
}

export type PeriodBucket = PeriodicReport['buckets'][number];

/** yyyy-mm-dd dates picked in the UI; `to` is inclusive. */
export interface DateRange {
  from?: string;
  to?: string;
}

export interface AccountReport {
  accountId: string;
  currency: string;
  from: string | null;
  to: string | null;
  openingBalance: string;
  closingBalance: string;
  totalIn: string;
  totalOut: string;
  creditCount: number;
  debitCount: number;
}

export interface StatusStatistics {
  total: number;
  success: number;
  failed: number;
  pending: number;
  successRate: number | null;
  failureRate: number | null;
  byType: { type: TransactionType; success: number; failed: number; pending: number }[];
  failureReasons: { failureReason: string; count: number }[];
}

export interface HistoryFilters {
  from?: string;
  to?: string;
  type?: TransactionType | '';
  minAmount?: string;
  maxAmount?: string;
  sort: string;
  page: number;
  size: number;
}

/** The system-wide search adds status, currency and an exact reference number. */
export interface TransactionSearch extends HistoryFilters {
  status?: TransactionStatus | '';
  currency?: string;
  referenceNo?: string;
}

export interface CurrencyReconciliation {
  currency: string;
  totalBalance: string;
  ledgerBalance: string;
  difference: string;
  mismatchedAccounts: number;
  activeAccounts: number;
  passiveAccounts: number;
  balanced: boolean;
}

export interface ReconciliationReport {
  checkedAt: string;
  balanced: boolean;
  currencies: CurrencyReconciliation[];
}
