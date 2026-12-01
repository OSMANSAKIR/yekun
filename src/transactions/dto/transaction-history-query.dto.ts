import { IntersectionType } from '@nestjs/swagger';
import { Prisma, TransactionType } from '@prisma/client';
import { IsEnum, IsOptional, Matches } from 'class-validator';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';
import { IsMoneyAmount } from '../../common/money/is-money-amount.decorator';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { IsNotLessThan } from '../../common/validation/is-not-less-than.decorator';

/** Only indexed / cheap-to-sort columns may be used for ordering. */
export const SORTABLE_FIELDS = ['createdAt', 'amount'] as const;
const SORT_PATTERN = new RegExp(`^(${SORTABLE_FIELDS.join('|')}),(asc|desc)$`);

const compareAmounts = (value: string, other: string) =>
  new Prisma.Decimal(value).comparedTo(other);

export class TransactionHistoryQueryDto extends IntersectionType(
  PaginationQueryDto,
  DateRangeQueryDto,
) {
  /** @example 'TRANSFER' */
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  /** Inclusive minimum amount. @example '100' */
  @IsOptional()
  @IsMoneyAmount()
  minAmount?: string;

  /** Inclusive maximum amount. @example '5000' */
  @IsOptional()
  @IsMoneyAmount()
  @IsNotLessThan<string>('minAmount', compareAmounts)
  maxAmount?: string;

  /** `<field>,<asc|desc>` where field is createdAt or amount. @example 'createdAt,desc' */
  @IsOptional()
  @Matches(SORT_PATTERN, {
    message: 'sort must be one of createdAt|amount followed by ,asc or ,desc',
  })
  sort: string = 'createdAt,desc';
}
