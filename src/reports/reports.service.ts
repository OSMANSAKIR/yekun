import { Injectable, Logger } from '@nestjs/common';
import { Account } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { ReportPeriod, ReportTimezone } from './dto/periodic-report-query.dto';
import { ReportRangeTooLargeException } from './exceptions/report-range-too-large.exception';
import {
  AccountMovementRow,
  CurrencyFlowRow,
  CurrencyReconciliation,
  FailureReasonRow,
  PeriodFlowRow,
  PeriodUnit,
  ReportRange,
  StatusCountsRow,
} from './report.types';
import { ReportsRepository } from './reports.repository';

/** About a year of days; the same cap for weeks and months still covers years of history. */
export const MAX_REPORT_PERIODS = 366;

const PERIOD_UNITS: Record<ReportPeriod, PeriodUnit> = {
  [ReportPeriod.Daily]: 'day',
  [ReportPeriod.Weekly]: 'week',
  [ReportPeriod.Monthly]: 'month',
};

/** Every figure is aggregated by PostgreSQL; no transaction rows are loaded into memory. */
@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly reports: ReportsRepository,
    private readonly accountsService: AccountsService,
  ) {}

  summary(range: ReportRange): Promise<CurrencyFlowRow[]> {
    return this.reports.summary(range);
  }

  /** Periods are counted first, so an oversized request is refused before any series is generated. */
  async periodic(
    period: ReportPeriod,
    range: ReportRange,
    timezone: ReportTimezone,
  ): Promise<PeriodFlowRow[]> {
    const query = { unit: PERIOD_UNITS[period], timezone, range };
    const periods = await this.reports.countPeriods(query);
    if (periods > MAX_REPORT_PERIODS) {
      throw new ReportRangeTooLargeException(periods, MAX_REPORT_PERIODS);
    }
    return this.reports.periodic(query);
  }

  async accountMovement(
    accountId: string,
    range: ReportRange,
  ): Promise<{ account: Account; movement: AccountMovementRow }> {
    const account = await this.accountsService.getById(accountId);
    return { account, movement: await this.reports.accountMovement(accountId, range) };
  }

  statusStatistics(
    range: ReportRange,
  ): Promise<{ byType: StatusCountsRow[]; failureReasons: FailureReasonRow[] }> {
    return this.reports.statusStatistics(range);
  }

  /**
   * A currency is balanced only when its total and every single account agree with the ledger.
   * Anything else means money was changed outside the settlement path, so it is logged as an error.
   */
  async reconciliation(): Promise<CurrencyReconciliation[]> {
    const rows = await this.reports.reconciliation();
    return rows.map((row) => {
      const balanced = row.difference.isZero() && row.mismatchedAccounts === 0;
      if (!balanced) {
        this.logger.error(
          {
            currency: row.currency,
            difference: row.difference.toFixed(),
            mismatchedAccounts: row.mismatchedAccounts,
          },
          'Account balances do not match the ledger',
        );
      }
      return { ...row, balanced };
    });
  }
}
