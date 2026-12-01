import { IsUUID } from 'class-validator';
import { IsMoneyAmount } from '../../common/money/is-money-amount.decorator';

export class TransferDto {
  /** @example 'aaaaaaaa-0000-4000-8000-000000000001' */
  @IsUUID()
  sourceAccountId!: string;

  /** @example 'aaaaaaaa-0000-4000-8000-000000000003' */
  @IsUUID()
  targetAccountId!: string;

  /** Positive decimal string, max 4 fractional digits. @example '1000.00' */
  @IsMoneyAmount()
  amount!: string;
}
