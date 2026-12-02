import { useState } from 'react';
import { useAccountReport } from '../../api/hooks';
import type { Account } from '../../api/types';
import { Card, ErrorAlert, Loading, Segmented } from '../../components/ui';
import { formatMoney } from '../../lib/format';
import { presetRange, type RangePreset } from '../../lib/ranges';

const PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'thisMonth', label: 'Bu ay' },
  { value: 'last30', label: 'Son 30 gün' },
  { value: 'all', label: 'Tümü' },
];

/** Opening + money in − money out = closing, straight from the ledger-based account report. */
export function AccountStatement({ account }: { account: Account }) {
  const [preset, setPreset] = useState<RangePreset>('thisMonth');
  const { data, isPending, error } = useAccountReport(account.id, presetRange(preset));

  return (
    <Card title="Hesap ekstresi">
      <Segmented label="Dönem" options={PRESETS} value={preset} onChange={setPreset} />
      <div className="mt-4">
        {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : (
          <dl className="space-y-2 text-sm tabular">
            <Line label="Açılış bakiyesi" value={formatMoney(data.openingBalance, data.currency)} />
            <Line label={`+ Giren (${data.creditCount} işlem)`} value={formatMoney(data.totalIn, data.currency)} tone="text-brand-700" />
            <Line label={`− Çıkan (${data.debitCount} işlem)`} value={formatMoney(data.totalOut, data.currency)} tone="text-signal-700" />
            <div className="border-t border-cream-200 pt-2">
              <Line label="Kapanış bakiyesi" value={formatMoney(data.closingBalance, data.currency)} strong />
            </div>
          </dl>
        )}
      </div>
    </Card>
  );
}

const Line = ({ label, value, tone = 'text-brand-900', strong = false }: { label: string; value: string; tone?: string; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4">
    <dt className={strong ? 'font-semibold text-brand-900' : 'text-stone-600'}>{label}</dt>
    <dd className={`${tone} ${strong ? 'text-base font-semibold' : 'font-medium'}`}>{value}</dd>
  </div>
);
