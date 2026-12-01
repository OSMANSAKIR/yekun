import { randomInt } from 'node:crypto';

const ACCOUNT_NUMBER_DIGITS = 24;

/**
 * IBAN-shaped number: "TR" + 24 random digits.
 * shortcut: no IBAN mod-97 check digits; add them if numbers must be valid for external rails.
 */
export function generateAccountNumber(): string {
  const digits = Array.from({ length: ACCOUNT_NUMBER_DIGITS }, () => randomInt(10)).join('');
  return `TR${digits}`;
}
