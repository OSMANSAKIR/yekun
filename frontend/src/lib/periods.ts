import type { PeriodicReport } from '../api/types';

export type Period = PeriodicReport['period'];

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'daily', label: 'Günlük' },
  { value: 'weekly', label: 'Haftalık' },
  { value: 'monthly', label: 'Aylık' },
];

/**
 * The calendar the panel asks reports in. The API fills empty periods with zeros, so series arrive
 * continuous; a period's start is formatted in the same zone it was cut in.
 */
export const REPORT_TIMEZONE = 'Europe/Istanbul';

const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: REPORT_TIMEZONE });
const longDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short', timeZone: REPORT_TIMEZONE });
const month = new Intl.DateTimeFormat('tr-TR', { month: 'short', year: '2-digit', timeZone: REPORT_TIMEZONE });
const longMonth = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: REPORT_TIMEZONE });

/** Axis label: "2 Ara" for days and weeks, "Ara 26" for months. */
export const periodLabel = (periodStart: string, period: Period) =>
  (period === 'monthly' ? month : day).format(new Date(periodStart));

/** Tooltip title: "2 Aralık 2026 Çar", "25 Kas – 1 Ara haftası" or "Kasım 2026". */
export function periodTitle(periodStart: string, period: Period): string {
  const start = new Date(periodStart);
  if (period === 'daily') return longDay.format(start);
  if (period === 'monthly') return longMonth.format(start);
  // Six days later in absolute time is the week's last day in any zone without DST changes (Istanbul has none).
  const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
  return `${day.format(start)} – ${day.format(end)} haftası`;
}
