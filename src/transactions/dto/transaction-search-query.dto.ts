import { TransactionStatus } from '@prisma/client';
import { IsEnum, IsISO4217CurrencyCode, IsOptional, Matches } from 'class-validator';
import { TransactionHistoryQueryDto } from './transaction-history-query.dto';

const REFERENCE_NO = /^TRX-\d{8}-\d{8}$/;

/** System-wide search: the account history filters plus status, currency and reference number. */
export class TransactionSearchQueryDto extends TransactionHistoryQueryDto {
  /** @example 'FAILED' */
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  /** @example 'TRY' */
  @IsOptional()
  @IsISO4217CurrencyCode()
  currency?: string;

  /** Exact match, served by the unique index. @example 'TRX-20261202-00000042' */
  @IsOptional()
  @Matches(REFERENCE_NO, { message: 'referenceNo must look like TRX-YYYYMMDD-00000001' })
  referenceNo?: string;
}
