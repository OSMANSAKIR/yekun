import { useState } from 'react';
import { useHistory } from '../api/hooks';
import type { Account, HistoryFilters, Transaction, TransactionType } from '../api/types';
import { formatDateTime, formatMoney } from '../lib/format';
import { failureLabel, STATUS_LABELS, TYPE_LABELS } from '../lib/labels';
import { Badge, Card, EmptyState, ErrorAlert, Field, Input, Loading, Pagination, Select } from './ui';
import { TransactionDetailModal } from './TransactionDetailModal';

const INITIAL: HistoryFilters = { sort: 'createdAt,desc', page: 1, size: 10, type: '' };
const STATUS_TONE = { SUCCESS: 'green', FAILED: 'red', PENDING: 'amber' } as const;

export function HistoryTable({ account }: { account: Account }) {
  const [filters, setFilters] = useState<HistoryFilters>(INITIAL);
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isPending, isFetching, error } = useHistory(account.id, filters);

  // Any filter change goes back to the first page.
  const setFilter = <K extends keyof HistoryFilters>(key: K, value: HistoryFilters[K]) =>
    setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? (value as number) : 1 }));

  return (
    <Card title="İşlem geçmişi" actions={isFetching && !isPending ? <span className="text-xs text-stone-400">Güncelleniyor…</span> : undefined}>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Başlangıç"><Input type="date" value={filters.from ?? ''} onChange={(e) => setFilter('from', e.target.value)} /></Field>
        <Field label="Bitiş (dahil)"><Input type="date" value={filters.to ?? ''} onChange={(e) => setFilter('to', e.target.value)} /></Field>
        <Field label="Tip">
          <Select value={filters.type} onChange={(e) => setFilter('type', e.target.value as TransactionType | '')}>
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
      </div>

      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : data.items.length === 0 ? (
        <EmptyState>Filtrelere uyan işlem yok.</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr>
                  <th className="pb-2 font-medium">Tarih</th>
                  <th className="pb-2 font-medium">Referans</th>
                  <th className="pb-2 font-medium">Tip</th>
                  <th className="pb-2 text-right font-medium">Tutar</th>
                  <th className="pb-2 pl-4 font-medium">Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((transaction) => (
                  <HistoryRow key={transaction.id} transaction={transaction} accountId={account.id} onSelect={() => setSelected(transaction.id)} />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={(page) => setFilter('page', page)} />
        </>
      )}
      <TransactionDetailModal transactionId={selected} onClose={() => setSelected(null)} />
    </Card>
  );
}

function HistoryRow({ transaction, accountId, onSelect }: { transaction: Transaction; accountId: string; onSelect: () => void }) {
  const incoming = transaction.targetAccountId === accountId;
  const failed = transaction.status !== 'SUCCESS';
  return (
    <tr onClick={onSelect} className="cursor-pointer border-t border-cream-100 hover:bg-cream-50">
      <td className="py-2.5 whitespace-nowrap text-stone-600">{formatDateTime(transaction.createdAt)}</td>
      <td className="py-2.5 font-mono text-xs text-stone-500">{transaction.referenceNo}</td>
      <td className="py-2.5">{TYPE_LABELS[transaction.type]}</td>
      <td className={`py-2.5 text-right font-medium whitespace-nowrap tabular ${failed ? 'text-stone-400 line-through' : incoming ? 'text-brand-600' : 'text-rose-600'}`}>
        {incoming ? '+' : '−'}
        {formatMoney(transaction.amount, transaction.currency)}
      </td>
      <td className="py-2.5 pl-4">
        <Badge tone={STATUS_TONE[transaction.status]}>{STATUS_LABELS[transaction.status]}</Badge>
        {transaction.failureReason && (
          <span className="ml-2 text-xs text-stone-500" title={transaction.failureReason}>
            {failureLabel(transaction.failureReason)}
          </span>
        )}
      </td>
    </tr>
  );
}
