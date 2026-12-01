import { IsEnum } from 'class-validator';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';

export enum ReportPeriod {
  Daily = 'daily',
  Weekly = 'weekly',
  Monthly = 'monthly',
}

export class PeriodicReportQueryDto extends DateRangeQueryDto {
  /** Bucket size; buckets are UTC calendar days, ISO weeks (Monday) or months. @example 'daily' */
  @IsEnum(ReportPeriod)
  period!: ReportPeriod;
}
