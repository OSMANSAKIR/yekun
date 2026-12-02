import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';

export enum ReportPeriod {
  Daily = 'daily',
  Weekly = 'weekly',
  Monthly = 'monthly',
}

/** Whitelisted: the value goes into AT TIME ZONE, and only these calendars are meaningful here. */
export const REPORT_TIMEZONES = ['UTC', 'Europe/Istanbul'] as const;
export type ReportTimezone = (typeof REPORT_TIMEZONES)[number];

export class PeriodicReportQueryDto extends DateRangeQueryDto {
  /** Bucket size: calendar days, ISO weeks (Monday) or months of `timezone`. @example 'daily' */
  @IsEnum(ReportPeriod)
  period!: ReportPeriod;

  /** Calendar the periods follow; a day in Istanbul starts at 21:00 UTC. @example 'Europe/Istanbul' */
  @IsOptional()
  @IsIn(REPORT_TIMEZONES)
  timezone: ReportTimezone = 'UTC';
}
