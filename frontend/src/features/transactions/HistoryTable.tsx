import { useState } from 'react';
import { useHistory } from '../../api/hooks';
import type { Account, AccountTransaction, HistoryFilters } from '../../api/types';
import { Badge, Card, EmptyState, ErrorAlert, Loading, Pagination } from '../../components/ui';
import { formatDateTime, formatMoney } from '../../lib/format';
import { failureLabel, STATUS_LABELS, STATUS_TONE, TYPE_LABELS } from '../../lib/labels';
import { HistoryFilterFields, type SetHistoryFilter } from './HistoryFilterFields';
import { TransactionDetailModal } from './TransactionDetailModal';

const INITIAL: HistoryFilters = { sort: 'createdAt,desc', page: 1, size: 10, type: '' };

export function HistoryTable({ account }: { account: Account }) {
  const [filters, setFilters] = useState<HistoryFilters>(INITIAL);
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isPending, isFetching, error } = useHistory(account.id, filters);

  // Any filter change goes back to the first page.
  const setFilter: SetHistoryFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value, page: key === 'page' ? (value as number) : 1 }));

  return (
    <Card title="İşlem geçmişi" actions={isFetching && !isPending ? <span className="text-xs text-stone-400">Güncelleniyor…</span> : undefined}>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <HistoryFilterFields filters={filters} setFilter={setFilter} />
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
                  <th className="pb-2 text-right font-medium">Bakiye</th>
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

function HistoryRow({ transaction, accountId, onSelect }: { transaction: AccountTransaction; accountId: string; onSelect: () => void }) {
  const incoming = transaction.targetAccountId === accountId;
  const failed = transaction.status !== 'SUCCESS';
  return (
    <tr onClick={onSelect} className="cursor-pointer border-t border-cream-100 hover:bg-cream-50">
      <td className="py-2.5 whitespace-nowrap text-stone-600">{formatDateTime(transaction.createdAt)}</td>
      <td className="py-2.5 font-mono text-xs whitespace-nowrap text-stone-500">{transaction.referenceNo}</td>
      <td className="py-2.5 pl-2 whitespace-nowrap">{TYPE_LABELS[transaction.type]}</td>
      <td className={`py-2.5 pl-3 text-right font-medium whitespace-nowrap tabular ${failed ? 'text-stone-400 line-through' : incoming ? 'text-brand-600' : 'text-rose-600'}`}>
        {incoming ? '+' : '−'}
        {formatMoney(transaction.amount, transaction.currency)}
      </td>
      <td className="py-2.5 pl-3 text-right whitespace-nowrap text-stone-600 tabular">
        {transaction.balanceAfter ? formatMoney(transaction.balanceAfter, transaction.currency) : <span className="text-stone-400">—</span>}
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
