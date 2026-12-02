import type { DateRange } from '../api/types';

/** yyyy-mm-dd in local time: the format of <input type="date"> and of DateRange. */
export const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export type RangePreset = 'today' | 'last7' | 'last30' | 'thisMonth' | 'all';

/** Open-ended ranges (no `to`) run up to now, so a refresh picks up the newest movements too. */
export function presetRange(preset: RangePreset): DateRange {
  const from = new Date();
  switch (preset) {
    case 'all':
      return {};
    case 'thisMonth':
      from.setDate(1);
      break;
    default:
      // The last N calendar days, today included.
      from.setDate(from.getDate() - ({ today: 0, last7: 6, last30: 29 } as const)[preset]);
  }
  return { from: toDateInput(from) };
}
