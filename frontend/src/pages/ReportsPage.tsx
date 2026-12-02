import { useState, type ReactNode } from 'react';
import { useAccountReport, usePeriodicReport, useStatusStatistics, useSummaryReport } from '../api/hooks';
import type { DateRange } from '../api/types';
import { AccountPicker, NO_ACCOUNT } from '../components/AccountPicker';
import { PageHeader } from '../components/Layout';
import { Card, EmptyState, ErrorAlert, Field, Input, Loading, Segmented } from '../components/ui';
import { formatMoney, formatPercent } from '../lib/format';
import { TYPE_LABELS } from '../lib/labels';
import { PERIODS, periodTitle, type Period } from '../lib/periods';

const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const lastDays = (days: number): DateRange => {
  const from = new Date();
  from.setDate(from.getDate() - days);
  return { from: toDateInput(from), to: toDateInput(new Date()) };
};

export function ReportsPage() {
  const [range, setRange] = useState<DateRange>(() => lastDays(30));

  return (
    <>
      <PageHeader
        title="Raporlar"
        subtitle="Tutarlar başarılı işlemlerden, para birimi bazında; bitiş günü dahildir."
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Başlangıç"><Input type="date" value={range.from ?? ''} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
            <Field label="Bitiş"><Input type="date" value={range.to ?? ''} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <SummarySection range={range} />
        <StatusSection range={range} />
        <PeriodicSection range={range} />
        <AccountSection range={range} />
      </div>
    </>
  );
}

function SummarySection({ range }: { range: DateRange }) {
  const { data, isPending, error } = useSummaryReport(range);
  return (
    <Card title="Toplam giren / çıkan para">
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : data.currencies.length === 0 ? <EmptyState>Bu aralıkta işlem yok.</EmptyState> : (
        <Table head={['Para birimi', 'Giren', 'Çıkan', 'Net', 'Transfer hacmi']}>
          {data.currencies.map((flow) => (
            <tr key={flow.currency} className="border-t border-cream-100">
              <td className="py-2 font-semibold">{flow.currency}</td>
              <td className="py-2 text-right text-brand-700">{formatMoney(flow.totalIn, flow.currency)}<Count value={flow.depositCount} /></td>
              <td className="py-2 text-right text-signal-700">{formatMoney(flow.totalOut, flow.currency)}<Count value={flow.withdrawalCount} /></td>
              <td className="py-2 text-right font-medium">{formatMoney(flow.netFlow, flow.currency)}</td>
              <td className="py-2 text-right">{formatMoney(flow.transferVolume, flow.currency)}<Count value={flow.transferCount} /></td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}

function StatusSection({ range }: { range: DateRange }) {
  const { data, isPending, error } = useStatusStatistics(range);
  return (
    <Card title="Başarılı / başarısız işlemler">
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center tabular">
            <Stat label="Başarı oranı" value={formatPercent(data.successRate)} />
            <Stat label="Başarılı" value={String(data.success)} />
            <Stat label="Başarısız" value={String(data.failed)} />
          </div>
          <Table head={['Tip', 'Başarılı', 'Başarısız', 'Bekleyen']}>
            {data.byType.map((row) => (
              <tr key={row.type} className="border-t border-cream-100">
                <td className="py-1.5">{TYPE_LABELS[row.type]}</td>
                <td className="py-1.5 text-right">{row.success}</td>
                <td className="py-1.5 text-right text-rose-700">{row.failed}</td>
                <td className="py-1.5 text-right">{row.pending}</td>
              </tr>
            ))}
          </Table>
          {data.failureReasons.length > 0 && (
            <p className="text-xs text-stone-500">
              Nedenler: {data.failureReasons.map((reason) => `${reason.failureReason} (${reason.count})`).join(', ')}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function PeriodicSection({ range }: { range: DateRange }) {
  const [period, setPeriod] = useState<Period>('weekly');
  const { data, isPending, error } = usePeriodicReport(period, range);
  return (
    <Card title="Günlük / haftalık / aylık rapor" actions={<Segmented label="Dönem" options={PERIODS} value={period} onChange={setPeriod} />}>
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : data.buckets.length === 0 ? <EmptyState>Bu aralıkta işlem yok.</EmptyState> : (
        <div className="max-h-96 overflow-y-auto">
          <Table head={['Dönem', 'Giren', 'Çıkan', 'Net', 'Transfer']}>
            {[...data.buckets].reverse().map((bucket) => (
              <tr key={bucket.periodStart + bucket.currency} className="border-t border-cream-100">
                <td className="py-2">{periodTitle(bucket.periodStart, period)} <span className="text-xs font-semibold text-stone-500">{bucket.currency}</span></td>
                <td className="py-2 text-right text-brand-700">{formatMoney(bucket.totalIn, bucket.currency)}</td>
                <td className="py-2 text-right text-signal-700">{formatMoney(bucket.totalOut, bucket.currency)}</td>
                <td className="py-2 text-right font-medium">{formatMoney(bucket.netFlow, bucket.currency)}</td>
                <td className="py-2 text-right">{formatMoney(bucket.transferVolume, bucket.currency)}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}
    </Card>
  );
}

function AccountSection({ range }: { range: DateRange }) {
  const [choice, setChoice] = useState(NO_ACCOUNT);
  const { data, isPending, error } = useAccountReport(choice.accountId, range);
  return (
    <Card title="Hesap hareket raporu">
      <AccountPicker label="Rapor" value={choice} onChange={setChoice} />
      {choice.accountId !== '' && (
        <div className="mt-5">
          {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : (
            <div className="grid grid-cols-2 gap-3 tabular sm:grid-cols-4">
              <Stat label="Açılış bakiyesi" value={formatMoney(data.openingBalance, data.currency)} />
              <Stat label={`Giren · ${data.creditCount}`} value={formatMoney(data.totalIn, data.currency)} />
              <Stat label={`Çıkan · ${data.debitCount}`} value={formatMoney(data.totalOut, data.currency)} />
              <Stat label="Kapanış bakiyesi" value={formatMoney(data.closingBalance, data.currency)} />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <table className="w-full text-sm tabular">
      <thead className="text-xs text-stone-500">
        <tr>
          {head.map((title, i) => <th key={title} className={`pb-2 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}>{title}</th>)}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

const Count = ({ value }: { value: number }) => <span className="block text-[11px] text-stone-400">{value} işlem</span>;

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-cream-50 px-3 py-2.5 ring-1 ring-cream-200">
    <p className="text-[11px] text-stone-500">{label}</p>
    <p className="mt-0.5 truncate text-base font-semibold text-brand-900" title={value}>{value}</p>
  </div>
);
