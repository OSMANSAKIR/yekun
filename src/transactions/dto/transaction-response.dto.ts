import { Transaction, TransactionStatus, TransactionType } from '@prisma/client';
import { formatMoney } from '../../common/money/money';

export class TransactionResponseDto {
  /** @example 'eeeeeeee-0000-4000-8000-000000000005' */
  id!: string;
  /** @example 'TRX-20261202-00000042' */
  referenceNo!: string;
  /** @example 'TRANSFER' */
  type!: TransactionType;
  /** @example 'SUCCESS' */
  status!: TransactionStatus;
  /** @example '1000.0000' */
  amount!: string;
  /** @example 'TRY' */
  currency!: string;
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  sourceAccountId!: string | null;
  /** @example 'aaaaaaaa-0000-4000-8000-000000000003' */
  targetAccountId!: string | null;
  /** Error code of a FAILED transaction. @example null */
  failureReason!: string | null;
  createdAt!: Date;
  completedAt!: Date | null;

  static from(this: void, transaction: Transaction): TransactionResponseDto {
    return {
      id: transaction.id,
      referenceNo: transaction.referenceNo,
      type: transaction.type,
      status: transaction.status,
      amount: formatMoney(transaction.amount),
      currency: transaction.currency,
      sourceAccountId: transaction.sourceAccountId,
      targetAccountId: transaction.targetAccountId,
      failureReason: transaction.failureReason,
      createdAt: transaction.createdAt,
      completedAt: transaction.completedAt,
    };
  }
}
