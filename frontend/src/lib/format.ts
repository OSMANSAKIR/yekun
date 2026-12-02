const moneyFormatters = new Map<string, Intl.NumberFormat>();

/** Formats a decimal string exactly: Intl accepts numeric strings, so no float conversion happens. */
export function formatMoney(amount: string, currency: string): string {
  if (!moneyFormatters.has(currency)) {
    moneyFormatters.set(
      currency,
      new Intl.NumberFormat('tr-TR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }),
    );
  }
  return moneyFormatters.get(currency)!.format(amount as Intl.StringNumericLiteral);
}

const dateTime = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));

export const formatPercent = (ratio: number | null) =>
  ratio === null ? '—' : `%${(ratio * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

/** The tail of a UUID: random v4 ids differ everywhere, and the seeded demo ids differ only at the end. */
export const shortId = (id: string) => `…${id.slice(-12)}`;

const compactMoney = new Map<string, Intl.NumberFormat>();

/** Rounded axis labels such as "₺120 B". Chart geometry only: amounts people read use formatMoney. */
export function formatCompactMoney(value: number, currency: string): string {
  if (!compactMoney.has(currency)) {
    compactMoney.set(currency, new Intl.NumberFormat('tr-TR', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }));
  }
  return compactMoney.get(currency)!.format(value);
}

/** Last four digits of an IBAN: enough to tell a customer's accounts apart. */
export const accountTail = (accountNumber: string) => `••${accountNumber.slice(-4)}`;
