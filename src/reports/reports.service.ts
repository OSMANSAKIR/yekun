import { Injectable } from '@nestjs/common';
import { Account } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { ReportPeriod } from './dto/periodic-report-query.dto';
import {
  AccountMovementRow,
  CurrencyFlowRow,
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
}
