import type { HistoryFilters, TransactionType } from '../../api/types';
import { Field, Input, Select } from '../../components/ui';
import { TYPE_LABELS } from '../../lib/labels';

export type SetHistoryFilter = <K extends keyof HistoryFilters>(key: K, value: HistoryFilters[K]) => void;

/** Date range, type, amount range and sort: the filters shared by an account's history and the system-wide list. */
export function HistoryFilterFields({ filters, setFilter }: { filters: HistoryFilters; setFilter: SetHistoryFilter }) {
  return (
    <>
      <Field label="Başlangıç"><Input type="date" value={filters.from ?? ''} onChange={(e) => setFilter('from', e.target.value)} /></Field>
      <Field label="Bitiş (dahil)"><Input type="date" value={filters.to ?? ''} onChange={(e) => setFilter('to', e.target.value)} /></Field>
      <Field label="Tip">
        <Select value={filters.type ?? ''} onChange={(e) => setFilter('type', e.target.value as TransactionType | '')}>
          <option value="">Tümü</option>
          {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </Field>
      <Field label="Min tutar"><Input inputMode="decimal" value={filters.minAmount ?? ''} onChange={(e) => setFilter('minAmount', e.target.value.replace(',', '.'))} /></Field>
      <Field label="Max tutar"><Input inputMode="decimal" value={filters.maxAmount ?? ''} onChange={(e) => setFilter('maxAmount', e.target.value.replace(',', '.'))} /></Field>
      <Field label="Sıralama">
        <Select value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
          <option value="createdAt,desc">En yeni</option>
          <option value="createdAt,asc">En eski</option>
          <option value="amount,desc">Tutar (azalan)</option>
          <option value="amount,asc">Tutar (artan)</option>
        </Select>
      </Field>
    </>
  );
}
