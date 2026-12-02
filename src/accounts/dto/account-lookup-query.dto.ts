import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/** IBANs are often written in groups of four: spaces are dropped and letters upper-cased first. */
const normalizeIban = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value;

export class AccountLookupQueryDto {
  /** Exact match on the unique account number. @example 'TR33 0006 1005 1978 6457 8413 26' */
  @Transform(normalizeIban)
  @Matches(/^TR\d{24}$/, { message: 'accountNumber must be TR followed by 24 digits' })
  accountNumber!: string;
}
