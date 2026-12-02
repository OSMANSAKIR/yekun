import { UserSummaryDto } from '../../auth/dto/user-summary.dto';
import { TransactionListItem } from '../transaction.types';
import { TransactionResponseDto } from './transaction-response.dto';

/** One side of a transaction as a list shows it: the account and its owner's name only (no national id or e-mail). */
export class AccountPartyDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  id!: string;
  /** @example 'TR330006100519786457841326' */
  accountNumber!: string;
  /** @example 'Ayşe Yılmaz' */
  customerName!: string;

  static from(this: void, account: TransactionListItem['sourceAccount']): AccountPartyDto | null {
    return (
      account && {
        id: account.id,
        accountNumber: account.accountNumber,
        customerName: account.customer.name,
      }
    );
  }
}

export class TransactionListItemDto extends TransactionResponseDto {
  /** Debited account; null for a deposit. */
  source!: AccountPartyDto | null;
  /** Credited account; null for a withdrawal. */
  target!: AccountPartyDto | null;
  /** Operator who requested the movement; null for seeded history. */
  performedBy!: UserSummaryDto | null;

  static fromItem(this: void, item: TransactionListItem): TransactionListItemDto {
    return {
      ...TransactionResponseDto.from(item),
      source: AccountPartyDto.from(item.sourceAccount),
      target: AccountPartyDto.from(item.targetAccount),
      performedBy: item.performer,
    };
  }
}
