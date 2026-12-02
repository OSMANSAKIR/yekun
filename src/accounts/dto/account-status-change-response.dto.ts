import { AccountStatus } from '@prisma/client';
import { UserSummaryDto } from '../../auth/dto/user-summary.dto';
import { StatusChangeWithUser } from '../accounts.repository';

export class AccountStatusChangeResponseDto {
  id!: string;
  /** @example 'ACTIVE' */
  oldStatus!: AccountStatus;
  /** @example 'PASSIVE' */
  newStatus!: AccountStatus;
  /** Operator who made the change. */
  changedBy!: UserSummaryDto;
  changedAt!: Date;

  static from(this: void, change: StatusChangeWithUser): AccountStatusChangeResponseDto {
    return {
      id: change.id,
      oldStatus: change.oldStatus,
      newStatus: change.newStatus,
      changedBy: change.user,
      changedAt: change.changedAt,
    };
  }
}
