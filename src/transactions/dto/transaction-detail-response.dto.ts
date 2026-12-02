import { EntryDirection, LedgerEntry } from '@prisma/client';
import { UserSummaryDto } from '../../auth/dto/user-summary.dto';
import { formatMoney } from '../../common/money/money';
import { TransactionWithLedger } from '../transaction.types';
import { TransactionResponseDto } from './transaction-response.dto';

export class LedgerEntryResponseDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  accountId!: string;
  /** @example 'DEBIT' */
  direction!: EntryDirection;
  /** @example '1000.0000' */
  amount!: string;
  /** Balance of the account right after this entry. @example '6500.0000' */
  balanceAfter!: string;

  static from(this: void, entry: LedgerEntry): LedgerEntryResponseDto {
    return {
      accountId: entry.accountId,
      direction: entry.direction,
      amount: formatMoney(entry.amount),
      balanceAfter: formatMoney(entry.balanceAfter),
    };
  }
}

export class TransactionDetailResponseDto extends TransactionResponseDto {
  /** Double-entry lines; empty for FAILED or PENDING transactions. */
  ledgerEntries!: LedgerEntryResponseDto[];
  /** Operator who requested the movement; null for seeded history. */
  performedBy!: UserSummaryDto | null;

  static fromDetail(this: void, transaction: TransactionWithLedger): TransactionDetailResponseDto {
    return {
      ...TransactionResponseDto.from(transaction),
      ledgerEntries: transaction.ledgerEntries.map(LedgerEntryResponseDto.from),
      performedBy: transaction.performer,
    };
  }
}
