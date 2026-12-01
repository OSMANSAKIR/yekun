import { IsISO4217CurrencyCode } from 'class-validator';

export class OpenAccountDto {
  /** ISO 4217 currency code; an account holds a single currency. @example 'TRY' */
  @IsISO4217CurrencyCode()
  currency!: string;
}
