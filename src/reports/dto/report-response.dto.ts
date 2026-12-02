import { TransactionType } from '@prisma/client';
import { formatMoney } from '../../common/money/money';
import {
  AccountMovementRow,
  CurrencyFlowRow,
  CurrencyReconciliation,
  FailureReasonRow,
  PeriodFlowRow,
  ReportRange,
  StatusCountsRow,
} from '../report.types';
import { ReportPeriod, ReportTimezone } from './periodic-report-query.dto';

const RATE_DECIMALS = 4;

export class CurrencyFlowDto {
  /** @example 'TRY' */
  currency!: string;
  /** Sum of successful deposits. @example '16000.0000' */
  totalIn!: string;
  /** Sum of successful withdrawals. @example '200.0000' */
  totalOut!: string;
  /** totalIn - totalOut. @example '15800.0000' */
  netFlow!: string;
  /** Money moved between accounts; does not change the system total. @example '2500.0000' */
  transferVolume!: string;
  depositCount!: number;
  withdrawalCount!: number;
  transferCount!: number;

  static from(this: void, row: CurrencyFlowRow): CurrencyFlowDto {
    return {
      currency: row.currency,
      totalIn: formatMoney(row.totalIn),
      totalOut: formatMoney(row.totalOut),
      netFlow: formatMoney(row.totalIn.minus(row.totalOut)),
      transferVolume: formatMoney(row.transferVolume),
      depositCount: row.depositCount,
      withdrawalCount: row.withdrawalCount,
      transferCount: row.transferCount,
    };
  }
}

export class PeriodFlowDto extends CurrencyFlowDto {
  /** Start of the UTC period. */
  periodStart!: Date;

  static fromPeriod(this: void, row: PeriodFlowRow): PeriodFlowDto {
    return { periodStart: row.periodStart, ...CurrencyFlowDto.from(row) };
  }
}

class ReportRangeDto {
  from!: Date | null;
  to!: Date | null;
}

const rangeOf = (range: ReportRange): ReportRangeDto => ({
  from: range.from ?? null,
  to: range.to ?? null,
});

export class SummaryReportDto extends ReportRangeDto {
  /** One entry per currency: amounts of different currencies are never added together. */
  currencies!: CurrencyFlowDto[];

  static from(this: void, range: ReportRange, rows: CurrencyFlowRow[]): SummaryReportDto {
    return { ...rangeOf(range), currencies: rows.map(CurrencyFlowDto.from) };
  }
}

export class PeriodicReportDto extends ReportRangeDto {
  /** @example 'daily' */
  period!: ReportPeriod;
  /** Calendar the periods follow. @example 'Europe/Istanbul' */
  timezone!: ReportTimezone;
  /** Every period of the range for every currency, empty ones as zeros, oldest first. */
  buckets!: PeriodFlowDto[];

  static from(
    this: void,
    period: ReportPeriod,
    timezone: ReportTimezone,
    range: ReportRange,
    rows: PeriodFlowRow[],
  ): PeriodicReportDto {
    return { ...rangeOf(range), period, timezone, buckets: rows.map(PeriodFlowDto.fromPeriod) };
  }
}

export class AccountReportDto extends ReportRangeDto {
  accountId!: string;
  /** @example 'TRY' */
  currency!: string;
  /** Balance at `from`. @example '10000.0000' */
  openingBalance!: string;
  /** Balance at `to` (openingBalance + totalIn - totalOut). @example '7500.0000' */
  closingBalance!: string;
  /** Sum of credits (deposits and incoming transfers). @example '0.0000' */
  totalIn!: string;
  /** Sum of debits (withdrawals and outgoing transfers). @example '2500.0000' */
  totalOut!: string;
  creditCount!: number;
  debitCount!: number;

  static from(
    this: void,
    account: { id: string; currency: string },
    range: ReportRange,
    row: AccountMovementRow,
  ): AccountReportDto {
    return {
      ...rangeOf(range),
      accountId: account.id,
      currency: account.currency,
      openingBalance: formatMoney(row.openingBalance),
      closingBalance: formatMoney(row.openingBalance.plus(row.totalIn).minus(row.totalOut)),
      totalIn: formatMoney(row.totalIn),
      totalOut: formatMoney(row.totalOut),
      creditCount: row.creditCount,
      debitCount: row.debitCount,
    };
  }
}

export class StatusCountsDto {
  /** @example 'TRANSFER' */
  type!: TransactionType;
  success!: number;
  failed!: number;
  pending!: number;
}

export class FailureReasonCountDto {
  /** @example 'INSUFFICIENT_BALANCE' */
  failureReason!: string;
  count!: number;
}

export class StatusStatisticsDto extends ReportRangeDto {
  total!: number;
  success!: number;
  failed!: number;
  pending!: number;
  /** success / (success + failed); null when nothing completed. @example 0.75 */
  successRate!: number | null;
  /** failed / (success + failed); null when nothing completed. @example 0.25 */
  failureRate!: number | null;
  byType!: StatusCountsDto[];
  failureReasons!: FailureReasonCountDto[];

  static from(
    this: void,
    range: ReportRange,
    byType: StatusCountsRow[],
    failureReasons: FailureReasonRow[],
  ): StatusStatisticsDto {
    const sum = (key: 'success' | 'failed' | 'pending') =>
      byType.reduce((total, row) => total + row[key], 0);
    const [success, failed, pending] = [sum('success'), sum('failed'), sum('pending')];
    const completed = success + failed;
    const rate = (count: number) =>
      completed === 0 ? null : Number((count / completed).toFixed(RATE_DECIMALS));
    return {
      ...rangeOf(range),
      total: completed + pending,
      success,
      failed,
      pending,
      successRate: rate(success),
      failureRate: rate(failed),
      byType,
      failureReasons,
    };
  }
}

export class CurrencyReconciliationDto {
  /** @example 'TRY' */
  currency!: string;
  /** Sum of the stored account balances. @example '16000.0000' */
  totalBalance!: string;
  /** The same total rebuilt from ledger lines (credits - debits). @example '16000.0000' */
  ledgerBalance!: string;
  /** totalBalance - ledgerBalance; '0.0000' when consistent. @example '0.0000' */
  difference!: string;
  /** Accounts whose stored balance differs from their own ledger lines. @example 0 */
  mismatchedAccounts!: number;
  activeAccounts!: number;
  passiveAccounts!: number;
  /** No difference in the total and in every single account. */
  balanced!: boolean;

  static from(this: void, row: CurrencyReconciliation): CurrencyReconciliationDto {
    return {
      currency: row.currency,
      totalBalance: formatMoney(row.totalBalance),
      ledgerBalance: formatMoney(row.ledgerBalance),
      difference: formatMoney(row.difference),
      mismatchedAccounts: row.mismatchedAccounts,
      activeAccounts: row.activeAccounts,
      passiveAccounts: row.passiveAccounts,
      balanced: row.balanced,
    };
  }
}

export class ReconciliationReportDto {
  /** Balances are a point-in-time snapshot; this is that point. */
  checkedAt!: Date;
  /** True when every currency is balanced. */
  balanced!: boolean;
  currencies!: CurrencyReconciliationDto[];

  static from(this: void, rows: CurrencyReconciliation[]): ReconciliationReportDto {
    return {
      checkedAt: new Date(),
      balanced: rows.every((row) => row.balanced),
      currencies: rows.map(CurrencyReconciliationDto.from),
    };
  }
}
