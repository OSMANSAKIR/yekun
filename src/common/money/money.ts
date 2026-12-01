import { Prisma } from '@prisma/client';

/** Matches NUMERIC(19,4) in the database. */
export const MONEY_SCALE = 4;

/** Money leaves the API as a string so JSON number (float) parsing on clients can never lose precision. */
export function formatMoney(amount: Prisma.Decimal): string {
  return amount.toFixed(MONEY_SCALE);
}
