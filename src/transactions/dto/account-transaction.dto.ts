import { formatMoney } from '../../common/money/money';
import { AccountHistoryItem } from '../transaction.types';
import { TransactionListItemDto } from './transaction-list-item.dto';

/** A row of one account's history, as on a bank statement. */
export class AccountTransactionDto extends TransactionListItemDto {
  /** This account's balance right after the movement (ledger balance_after); null if it failed. @example '6500.0000' */
  balanceAfter!: string | null;

  static fromHistory(this: void, item: AccountHistoryItem): AccountTransactionDto {
    const [entry] = item.ledgerEntries;
    return {
      ...TransactionListItemDto.fromItem(item),
      balanceAfter: entry ? formatMoney(entry.balanceAfter) : null,
    };
  }
}
