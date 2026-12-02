/** Who did something: enough to show in an audit trail, nothing sensitive. */
export class UserSummaryDto {
  /** @example 'dddddddd-0000-4000-8000-000000000001' */
  id!: string;
  /** @example 'demo' */
  username!: string;
}
