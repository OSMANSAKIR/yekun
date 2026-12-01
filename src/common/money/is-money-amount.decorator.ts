import { applyDecorators } from '@nestjs/common';
import { IsString, Matches } from 'class-validator';

/**
 * A strictly positive decimal string with at most 15 integer and 4 fractional digits (fits NUMERIC(19,4)).
 * Strings, not JSON numbers: a float such as 0.1 cannot be represented exactly.
 * More than 4 fractional digits is rejected instead of silently rounded.
 */
const MONEY_AMOUNT = /^(?!0+(\.0+)?$)\d{1,15}(\.\d{1,4})?$/;

export function IsMoneyAmount(): PropertyDecorator {
  return applyDecorators(
    IsString(),
    Matches(MONEY_AMOUNT, {
      message: '$property must be a positive decimal string with at most 4 fractional digits',
    }),
  );
}
