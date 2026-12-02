import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DateRangeQueryDto } from '../common/dto/date-range-query.dto';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { PeriodicReportQueryDto } from './dto/periodic-report-query.dto';
import {
  AccountReportDto,
  PeriodicReportDto,
  ReconciliationReportDto,
  StatusStatisticsDto,
  SummaryReportDto,
} from './dto/report-response.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Invalid date range or period' })
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('summary')
  @ApiOkResponse({ type: SummaryReportDto, description: 'Total money in/out per currency' })
  async summary(@Query() range: DateRangeQueryDto): Promise<SummaryReportDto> {
    return SummaryReportDto.from(range, await this.reportsService.summary(range));
  }

  @Get('periodic')
  @ApiOkResponse({
    type: PeriodicReportDto,
    description: 'Daily, weekly or monthly money flows; empty periods are returned as zeros',
  })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'REPORT_RANGE_TOO_LARGE when the range spans more than 366 periods',
  })
  async periodic(@Query() query: PeriodicReportQueryDto): Promise<PeriodicReportDto> {
    const rows = await this.reportsService.periodic(query.period, query, query.timezone);
    return PeriodicReportDto.from(query.period, query.timezone, query, rows);
  }

  @Get('accounts/:accountId')
  @ApiOkResponse({ type: AccountReportDto, description: 'Financial movements of one account' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'ACCOUNT_NOT_FOUND' })
  async accountMovement(
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() range: DateRangeQueryDto,
  ): Promise<AccountReportDto> {
    const { account, movement } = await this.reportsService.accountMovement(accountId, range);
    return AccountReportDto.from(account, range, movement);
  }

  @Get('reconciliation')
  @ApiOkResponse({
    type: ReconciliationReportDto,
    description: 'Stored account balances compared with the ledger, per currency',
  })
  async reconciliation(): Promise<ReconciliationReportDto> {
    return ReconciliationReportDto.from(await this.reportsService.reconciliation());
  }

  @Get('status-stats')
  @ApiOkResponse({ type: StatusStatisticsDto, description: 'Success vs. failure statistics' })
  async statusStatistics(@Query() range: DateRangeQueryDto): Promise<StatusStatisticsDto> {
    const { byType, failureReasons } = await this.reportsService.statusStatistics(range);
    return StatusStatisticsDto.from(range, byType, failureReasons);
  }
}
