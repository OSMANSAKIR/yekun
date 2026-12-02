import { useState } from 'react';
import { Link } from 'react-router';
import { toQuery } from '../api/client';
import { usePeriodicReport, useReconciliation, useStatusStatistics, useSummaryReport } from '../api/hooks';
import type { CurrencyFlow, CurrencyReconciliation, DateRange, PeriodBucket } from '../api/types';
import { BarChart, Donut, LineChart, type Series } from '../components/charts';
import { PageHeader } from '../components/Layout';
import { Badge, Card, EmptyState, ErrorAlert, Loading, Segmented } from '../components/ui';
import { formatCompactMoney, formatMoney, formatPercent } from '../lib/format';
import { failureLabel, TYPE_LABELS } from '../lib/labels';
import { PERIODS, periodLabel, periodTitle, type Period } from '../lib/periods';
import { presetRange, type RangePreset } from '../lib/ranges';

const CURRENCY_NAMES: Record<string, string> = { TRY: 'Türk lirası', USD: 'ABD doları', EUR: 'Euro' };
const CURRENCY_ORDER = ['TRY', 'USD', 'EUR'];
const byCurrencyOrder = (a: string, b: string) =>
  (CURRENCY_ORDER.indexOf(a) + 1 || 99) - (CURRENCY_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b);

export const FLOW_SERIES: Series[] = [
  { name: 'Giren', color: '#244c3c' },
  { name: 'Çıkan', color: '#fa6e06' },
  { name: 'Transfer', color: '#425e6a', dashed: true },
];

// Numbers drive chart geometry only; the tooltip shows the exact decimal strings.
const flowValues = (bucket: PeriodBucket) => [Number(bucket.totalIn), Number(bucket.totalOut), Number(bucket.transferVolume)];
const totalVolume = (bucket: PeriodBucket) => flowValues(bucket).reduce((sum, value) => sum + value, 0);

const RANGES: { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Bugün' },
  { value: 'last7', label: '7 gün' },
  { value: 'last30', label: '30 gün' },
  { value: 'all', label: 'Tümü' },
];

export function DashboardPage() {
  const [preset, setPreset] = useState<RangePreset>('last30');
  const [period, setPeriod] = useState<Period>('daily');
  const range = presetRange(preset);
  const rangeLabel = RANGES.find((option) => option.value === preset)!.label;
  const summary = useSummaryReport(range);

  return (
    <>
      <PageHeader
        title="Genel bakış"
        subtitle={<LiveStatus updatedAt={summary.dataUpdatedAt} />}
        actions={
          <div className="flex flex-wrap gap-2">
            <Segmented label="Tarih aralığı" options={RANGES} value={preset} onChange={setPreset} />
            <Segmented label="Grafik dönemi" options={PERIODS} value={period} onChange={setPeriod} />
          </div>
        }
      />
      <div className="space-y-6">
        <ReconciliationCards />
        {summary.isPending ? <Loading /> : summary.error ? <ErrorAlert error={summary.error} /> : summary.data.currencies.length === 0 ? (
          <Card><EmptyState>Bu aralıkta başarılı bir işlem yok.</EmptyState></Card>
        ) : (
          <CurrencyCards flows={summary.data.currencies} period={period} range={range} rangeLabel={rangeLabel} />
        )}
        <div className="grid gap-6 lg:grid-cols-3">
          <FlowChart period={period} range={range} />
          <StatusPanel range={range} />
        </div>
      </div>
    </>
  );
}

/** Point-in-time check, independent of the date range: stored balances against the ledger. */
function ReconciliationCards() {
  const { data, isPending, error } = useReconciliation();
  if (isPending) return <Loading />;
  if (error) return <ErrorAlert error={error} />;
  const currencies = [...data.currencies].sort((a, b) => byCurrencyOrder(a.currency, b.currency));
  return (
    <section aria-label="Mutabakat">
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {currencies.map((row) => <ReconciliationCard key={row.currency} row={row} />)}
      </div>
    </section>
  );
}

function ReconciliationCard({ row }: { row: CurrencyReconciliation }) {
  const { currency } = row;
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ${row.balanced ? 'ring-cream-200' : 'ring-2 ring-rose-400'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-stone-500">Sistemdeki toplam bakiye · {currency}</p>
        {row.balanced ? (
          <Badge tone="green">✓ Mutabakat tamam</Badge>
        ) : (
          <Badge tone="red">Fark: {formatMoney(row.difference, currency)}</Badge>
        )}
      </div>
      <p className="mt-1 truncate text-2xl font-semibold tracking-tight text-brand-900 tabular" title={formatMoney(row.totalBalance, currency)}>
        {formatMoney(row.totalBalance, currency)}
      </p>
      <dl className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-stone-500 tabular">
        <div className="flex gap-1.5"><dt>Ledger toplamı</dt><dd className="font-medium text-stone-700">{formatMoney(row.ledgerBalance, currency)}</dd></div>
        <div className="flex gap-1.5"><dt>Hesaplar</dt><dd className="font-medium text-stone-700">{row.activeAccounts} aktif · {row.passiveAccounts} pasif</dd></div>
      </dl>
      {row.mismatchedAccounts > 0 && (
        <p className="mt-2 text-xs font-medium text-rose-700">{row.mismatchedAccounts} hesabın bakiyesi kendi ledger kayıtlarıyla uyuşmuyor.</p>
      )}
    </div>
  );
}

function LiveStatus({ updatedAt }: { updatedAt: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-signal-500 opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-signal-500" />
      </span>
      Canlı: 15 saniyede bir yenilenir
      {updatedAt > 0 && <span className="text-stone-400">· son güncelleme {new Date(updatedAt).toLocaleTimeString('tr-TR')}</span>}
    </span>
  );
}

function CurrencyCards({ flows, period, range, rangeLabel }: { flows: CurrencyFlow[]; period: Period; range: DateRange; rangeLabel: string }) {
  const periodic = usePeriodicReport(period, range);
  const sorted = [...flows].sort((a, b) => byCurrencyOrder(a.currency, b.currency));
  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {sorted.map((flow) => (
        <CurrencyCard key={flow.currency} flow={flow} period={period} rangeLabel={rangeLabel} buckets={periodic.data?.buckets.filter((bucket) => bucket.currency === flow.currency) ?? null} />
      ))}
    </div>
  );
}

function CurrencyCard({ flow, period, rangeLabel, buckets }: { flow: CurrencyFlow; period: Period; rangeLabel: string; buckets: PeriodBucket[] | null }) {
  const { currency } = flow;
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className="rounded-md bg-brand-700 px-1.5 py-0.5 text-xs font-bold text-cream-50">{currency}</span>
          {CURRENCY_NAMES[currency] ?? currency}
        </span>
      }
      actions={<span className="text-xs text-stone-500">{rangeLabel}</span>}
    >
      <dl className="grid grid-cols-3 gap-3 tabular">
        <Metric label="Giren" value={formatMoney(flow.totalIn, currency)} note={`${flow.depositCount} yatırma`} tone="text-brand-700" />
        <Metric label="Çıkan" value={formatMoney(flow.totalOut, currency)} note={`${flow.withdrawalCount} çekme`} tone="text-signal-700" />
        <Metric label="Net" value={formatMoney(flow.netFlow, currency)} note={`${flow.transferCount} transfer`} />
      </dl>
      <p className="mt-5 text-xs font-medium text-stone-500">İşlem hacmi (giren + çıkan + transfer)</p>
      {buckets === null ? <Loading /> : buckets.length === 0 ? <EmptyState>Bu dönemde hareket yok.</EmptyState> : (
        <LineChart
          label={`${currency} işlem hacmi`}
          className="h-32"
          points={buckets.map((bucket) => ({ label: periodLabel(bucket.periodStart, period), values: [totalVolume(bucket)] }))}
          series={[{ name: 'Hacim', color: '#244c3c' }]}
          formatAxis={(value) => formatCompactMoney(value, currency)}
          tooltip={(index) => <BucketTooltip bucket={buckets[index]} period={period} />}
        />
      )}
    </Card>
  );
}

const Metric = ({ label, value, note, tone = 'text-brand-900' }: { label: string; value: string; note: string; tone?: string }) => (
  <div className="min-w-0">
    <dt className="text-xs text-stone-500">{label}</dt>
    <dd className={`mt-0.5 truncate text-sm font-semibold ${tone}`} title={value}>{value}</dd>
    <dd className="text-[11px] text-stone-400">{note}</dd>
  </div>
);

/** What one period means: how much came in, went out and moved between accounts, and how many operations. */
export function BucketTooltip({ bucket, period }: { bucket: PeriodBucket; period: Period }) {
  const rows = [
    { label: 'Giren (yatırma)', amount: bucket.totalIn, count: bucket.depositCount, color: FLOW_SERIES[0].color },
    { label: 'Çıkan (çekme)', amount: bucket.totalOut, count: bucket.withdrawalCount, color: FLOW_SERIES[1].color },
    { label: 'Hesaplar arası transfer', amount: bucket.transferVolume, count: bucket.transferCount, color: FLOW_SERIES[2].color },
  ];
  return (
    <div className="space-y-1.5">
      <p className="font-semibold">{periodTitle(bucket.periodStart, period)}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center justify-between gap-4 tabular">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full ring-1 ring-cream-50/40" style={{ background: row.color }} />
            {row.label}
          </span>
          <span>
            {formatMoney(row.amount, bucket.currency)} <span className="text-cream-200/60">· {row.count}</span>
          </span>
        </p>
      ))}
      <p className="flex justify-between gap-4 border-t border-white/15 pt-1.5 tabular">
        <span>Net akış</span>
        <span className="font-semibold">{formatMoney(bucket.netFlow, bucket.currency)}</span>
      </p>
    </div>
  );
}

function FlowChart({ period, range }: { period: Period; range: DateRange }) {
  const [currency, setCurrency] = useState('TRY');
  const { data, isPending, error } = usePeriodicReport(period, range);

  const currencies = [...new Set(data?.buckets.map((bucket) => bucket.currency) ?? [])].sort(byCurrencyOrder);
  const buckets = (data?.buckets ?? []).filter((bucket) => bucket.currency === currency).slice(-12);

  return (
    <Card
      className="lg:col-span-2"
      title="Dönemsel para akışı"
      actions={
        currencies.length > 1 && (
          <Segmented label="Para birimi" options={currencies.map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} />
        )
      }
    >
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : buckets.length === 0 ? (
        <EmptyState>Bu para biriminde hareket yok.</EmptyState>
      ) : (
        <BarChart
          label={`${currency} dönemsel para akışı`}
          className="h-72"
          points={buckets.map((bucket) => ({ label: periodLabel(bucket.periodStart, period), values: flowValues(bucket) }))}
          series={FLOW_SERIES}
          formatAxis={(value) => formatCompactMoney(value, currency)}
          tooltip={(index) => <BucketTooltip bucket={buckets[index]} period={period} />}
        />
      )}
      <p className="mt-3 text-xs text-stone-500">
        Seçili aralığın son 12 dönemi, İstanbul takvimi (hareketsiz dönemler sıfır görünür). Bir sütunun üzerine gelin (ya da grafiği seçip ok tuşlarını kullanın): o dönemde giren, çıkan ve
        hesaplar arasında transfer edilen tutarlar ile işlem sayıları görünür.
      </p>
    </Card>
  );
}

function StatusPanel({ range }: { range: DateRange }) {
  const { data, isPending, error } = useStatusStatistics(range);
  return (
    <Card
      title="İşlem başarısı"
      actions={
        <Link to={`/transactions${toQuery({ status: 'FAILED', from: range.from })}`} className="text-xs font-medium text-brand-700 hover:underline">
          Başarısız işlemleri gör →
        </Link>
      }
    >
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-5">
            <Donut
              label={`Başarı oranı ${formatPercent(data.successRate)}`}
              segments={[{ value: data.success, color: '#244c3c' }, { value: data.failed, color: '#fa6e06' }, { value: data.pending, color: '#c8c89c' }]}
            >
              <div>
                <p className="text-2xl font-semibold text-brand-900 tabular">{formatPercent(data.successRate)}</p>
                <p className="text-[11px] text-stone-500">başarılı</p>
              </div>
            </Donut>
            <dl className="space-y-2 text-sm tabular">
              <LegendRow color="#244c3c" label="Başarılı" value={data.success} />
              <LegendRow color="#fa6e06" label="Başarısız" value={data.failed} />
              <LegendRow color="#c8c89c" label="Bekleyen" value={data.pending} />
            </dl>
          </div>
          <table className="w-full text-sm tabular">
            <thead className="text-xs text-stone-500">
              <tr><th className="text-left font-medium">Tip</th><th className="text-right font-medium">Başarılı</th><th className="text-right font-medium">Başarısız</th></tr>
            </thead>
            <tbody>
              {data.byType.map((row) => (
                <tr key={row.type} className="border-t border-cream-100">
                  <td className="py-1.5">{TYPE_LABELS[row.type]}</td>
                  <td className="py-1.5 text-right text-brand-700">{row.success}</td>
                  <td className="py-1.5 text-right text-rose-700">{row.failed}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.failureReasons.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-stone-500">Başarısızlık nedenleri</p>
              <ul className="space-y-1.5">
                {data.failureReasons.map((reason) => (
                  <li key={reason.failureReason} className="flex items-center justify-between text-sm">
                    <span className="text-stone-600" title={reason.failureReason}>{failureLabel(reason.failureReason)}</span>
                    <Badge tone="red">{reason.count}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

const LegendRow = ({ color, label, value }: { color: string; label: string; value: number }) => (
  <div className="flex items-center gap-2">
    <span className="size-2.5 rounded-full" style={{ background: color }} />
    <dt className="text-stone-600">{label}</dt>
    <dd className="ml-auto pl-4 font-semibold">{value}</dd>
  </div>
);
