import type { PeriodBucket, PeriodicReport } from '../api/types';

export type Period = PeriodicReport['period'];

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'daily', label: 'Günlük' },
  { value: 'weekly', label: 'Haftalık' },
  { value: 'monthly', label: 'Aylık' },
];

function nextStart(time: number, period: Period): number {
  const date = new Date(time);
  if (period === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);
  else date.setUTCDate(date.getUTCDate() + (period === 'weekly' ? 7 : 1));
  return date.getTime();
}

const emptyBucket = (periodStart: string, currency: string): PeriodBucket => ({
  periodStart,
  currency,
  totalIn: '0',
  totalOut: '0',
  netFlow: '0',
  transferVolume: '0',
  depositCount: 0,
  withdrawalCount: 0,
  transferCount: 0,
});

/** The API returns only periods with activity; a chart needs every period, so the gaps become empty buckets. */
export function continuousBuckets(buckets: PeriodBucket[], period: Period, currency: string): PeriodBucket[] {
  const byStart = new Map(
    buckets.filter((bucket) => bucket.currency === currency).map((bucket) => [new Date(bucket.periodStart).getTime(), bucket]),
  );
  if (byStart.size === 0) return [];
  const starts = [...byStart.keys()];
  const filled: PeriodBucket[] = [];
  for (let time = Math.min(...starts); time <= Math.max(...starts); time = nextStart(time, period)) {
    filled.push(byStart.get(time) ?? emptyBucket(new Date(time).toISOString(), currency));
  }
  return filled;
}

// Buckets are UTC calendar periods, so they are formatted in UTC too.
const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('tr-TR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const longMonth = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Axis label: "2 Ara" for days and weeks, "Ara 26" for months. */
export const periodLabel = (periodStart: string, period: Period) =>
  (period === 'monthly' ? month : day).format(new Date(periodStart));

/** Tooltip title: "2 Aralık 2026 Çar", "25 Kas – 1 Ara haftası" or "Kasım 2026". */
export function periodTitle(periodStart: string, period: Period): string {
  const start = new Date(periodStart);
  if (period === 'daily') return longDay.format(start);
  if (period === 'monthly') return longMonth.format(start);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return `${day.format(start)} – ${day.format(end)} haftası`;
}
