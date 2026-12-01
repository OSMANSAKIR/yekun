import { Account, AccountStatus } from '@prisma/client';
import { formatMoney } from '../../common/money/money';

export class AccountResponseDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  id!: string;
  /** @example 'TR330006100519786457841326' */
  accountNumber!: string;
  /** @example '11111111-1111-4111-8111-111111111111' */
  customerId!: string;
  /** @example 'TRY' */
  currency!: string;
  /** Decimal string with 4 fractional digits. @example '7500.0000' */
  balance!: string;
  /** @example 'ACTIVE' */
  status!: AccountStatus;
  createdAt!: Date;
  updatedAt!: Date;

  static from(this: void, account: Account): AccountResponseDto {
    const { id, accountNumber, customerId, currency, status, createdAt, updatedAt } = account;
    return {
      id,
      accountNumber,
      customerId,
      currency,
      balance: formatMoney(account.balance),
      status,
      createdAt,
      updatedAt,
    };
  }
}
