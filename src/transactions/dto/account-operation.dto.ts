import { IsUUID } from 'class-validator';
import { IsMoneyAmount } from '../../common/money/is-money-amount.decorator';

/** Body of a deposit or a withdrawal. */
export class AccountOperationDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  @IsUUID()
  accountId!: string;

  /** Positive decimal string, max 4 fractional digits. @example '250.50' */
  @IsMoneyAmount()
  amount!: string;
}
