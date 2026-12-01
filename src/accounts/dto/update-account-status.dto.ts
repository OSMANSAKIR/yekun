import { AccountStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateAccountStatusDto {
  /** PASSIVE accounts can neither send nor receive money. @example 'PASSIVE' */
  @IsEnum(AccountStatus)
  status!: AccountStatus;
}
