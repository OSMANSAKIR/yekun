import { Type } from 'class-transformer';
import { IsDate, IsOptional } from 'class-validator';
import { IsNotLessThan } from '../validation/is-not-less-than.decorator';

/** Half-open interval [from, to): consecutive periods never count the same row twice. */
export class DateRangeQueryDto {
  /** Inclusive lower bound (ISO 8601). @example '2026-11-01T00:00:00Z' */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  /** Exclusive upper bound (ISO 8601). @example '2026-12-01T00:00:00Z' */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsNotLessThan<Date>('from', (to, from) => to.getTime() - from.getTime())
  to?: Date;
}
