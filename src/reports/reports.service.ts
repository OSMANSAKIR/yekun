import { Injectable, Logger } from '@nestjs/common';
import { Account } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { ReportPeriod } from './dto/periodic-report-query.dto';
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

  periodic(period: ReportPeriod, range: ReportRange): Promise<PeriodFlowRow[]> {
    return this.reports.periodic(PERIOD_UNITS[period], range);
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
