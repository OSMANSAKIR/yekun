import { AccountStatus } from '@prisma/client';
import { AccountWithOwner } from '../accounts.repository';

/**
 * What a sender needs to recognise a payee before transferring: the account, its currency and status, and
 * the owner's name. No balance and no other personal data, since knowing an account number is enough to ask.
 */
export class AccountLookupResponseDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000003' */
  id!: string;
  /** @example 'TR330006100519786457841328' */
  accountNumber!: string;
  /** @example 'TRY' */
  currency!: string;
  /** @example 'ACTIVE' */
  status!: AccountStatus;
  /** @example 'Mehmet Demir' */
  customerName!: string;

  static from(this: void, account: AccountWithOwner): AccountLookupResponseDto {
    return {
      id: account.id,
      accountNumber: account.accountNumber,
      currency: account.currency,
      status: account.status,
      customerName: account.customer.name,
    };
  }
}
