import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useTransactions } from '../api/hooks';
import type { AccountParty, TransactionListItem, TransactionSearch, TransactionStatus, TransactionType } from '../api/types';
import { PageHeader } from '../components/Layout';
import { Badge, Button, Card, EmptyState, ErrorAlert, Field, Input, Loading, Pagination, Select } from '../components/ui';
import { HistoryFilterFields } from '../features/transactions/HistoryFilterFields';
import { TransactionDetailModal } from '../features/transactions/TransactionDetailModal';
import { accountTail, formatDateTime, formatMoney } from '../lib/format';
import { CURRENCIES, failureLabel, STATUS_LABELS, STATUS_TONE, TYPE_LABELS } from '../lib/labels';

const DEFAULT_SORT = 'createdAt,desc';
const PAGE_SIZE = 20;

type SetSearch = <K extends keyof TransactionSearch>(key: K, value: TransactionSearch[K]) => void;

/** Filters live in the URL query string, so a filtered list can be bookmarked and shared. */
function useSearchInUrl(): [TransactionSearch, SetSearch, (referenceNo: string) => void] {
  const [params, setParams] = useSearchParams();
  const text = (key: string) => params.get(key) ?? '';
  const search: TransactionSearch = {
    status: text('status') as TransactionStatus | '',
    type: text('type') as TransactionType | '',
    currency: text('currency'),
    from: text('from'),
    to: text('to'),
    minAmount: text('minAmount'),
    maxAmount: text('maxAmount'),
    referenceNo: text('referenceNo'),
    sort: params.get('sort') ?? DEFAULT_SORT,
    page: Math.max(1, Number(params.get('page')) || 1),
    size: PAGE_SIZE,
  };
  const setSearch: SetSearch = (key, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === '' || value === undefined || (key === 'sort' && value === DEFAULT_SORT) || (key === 'page' && value === 1)) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
      // Any filter change goes back to the first page.
      if (key !== 'page') next.delete('page');
      return next;
    });
  // A reference number is unique, so searching by it replaces every other filter.
  const searchReference = (referenceNo: string) => setParams(referenceNo ? { referenceNo } : {});
  return [search, setSearch, searchReference];
}

export function TransactionsPage() {
  const [search, setSearch, searchReference] = useSearchInUrl();
  const { data, isPending, isFetching, isPlaceholderData, error } = useTransactions(search);
  const [selected, setSelected] = useState<string | null>(null);
  const [dismissedReference, setDismissedReference] = useState<string>();

  // An exact reference match opens its detail straight away (once; closing it keeps it closed).
  const referenceMatch =
    search.referenceNo && search.referenceNo !== dismissedReference && !isPlaceholderData && data?.items.length === 1
      ? data.items[0].id
      : null;
  const closeDetail = () => {
    setSelected(null);
    setDismissedReference(search.referenceNo);
  };

  return (
    <>
      <PageHeader
        title="İşlemler"
        subtitle={data ? `${data.totalItems} işlem · tüm hesaplar` : 'Tüm hesaplar'}
        actions={<ReferenceSearch initial={search.referenceNo ?? ''} onSearch={searchReference} />}
      />
      <Card actions={isFetching && !isPending ? <span className="text-xs text-stone-400">Güncelleniyor…</span> : undefined} title="Filtreler">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Durum">
            <Select value={search.status} onChange={(e) => setSearch('status', e.target.value as TransactionStatus | '')}>
              <option value="">Tümü</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Field>
          <Field label="Para birimi">
            <Select value={search.currency} onChange={(e) => setSearch('currency', e.target.value)}>
              <option value="">Tümü</option>
              {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
            </Select>
          </Field>
          <HistoryFilterFields filters={search} setFilter={setSearch} />
        </div>
      </Card>

      <Card className="mt-6">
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
                    <th className="pb-2 font-medium">Kaynak → Hedef</th>
                    <th className="pb-2 text-right font-medium">Tutar</th>
                    <th className="pb-2 pl-4 font-medium">Durum</th>
                    <th className="pb-2 font-medium">İşlemi yapan</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((transaction) => (
                    <Row key={transaction.id} transaction={transaction} onSelect={() => setSelected(transaction.id)} />
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={(page) => setSearch('page', page)} />
          </>
        )}
      </Card>
      <TransactionDetailModal transactionId={selected ?? referenceMatch} onClose={closeDetail} />
    </>
  );
}

function ReferenceSearch({ initial, onSearch }: { initial: string; onSearch: (reference: string) => void }) {
  const [reference, setReference] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(reference.trim().toUpperCase());
  };
  return (
    <form onSubmit={submit} className="flex items-end gap-2" role="search">
      <Field label="Referans no ile ara">
        <Input
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="TRX-20261202-00000042"
          pattern="\s*[Tt][Rr][Xx]-\d{8}-\d{8}\s*"
          title="TRX-YYYYMMDD-00000001 biçiminde"
          className="w-64 font-mono text-xs"
        />
      </Field>
      <Button type="submit" variant="secondary">Ara</Button>
      {initial && (
        <Button type="button" variant="ghost" onClick={() => { setReference(''); onSearch(''); }}>
          Temizle
        </Button>
      )}
    </form>
  );
}

function Row({ transaction, onSelect }: { transaction: TransactionListItem; onSelect: () => void }) {
  const failed = transaction.status !== 'SUCCESS';
  return (
    <tr onClick={onSelect} className="cursor-pointer border-t border-cream-100 hover:bg-cream-50">
      <td className="py-2.5 whitespace-nowrap text-stone-600">{formatDateTime(transaction.createdAt)}</td>
      <td className="py-2.5 font-mono text-xs text-stone-500">{transaction.referenceNo}</td>
      <td className="py-2.5 whitespace-nowrap">{TYPE_LABELS[transaction.type]}</td>
      <td className="py-2.5 whitespace-nowrap">
        <Party party={transaction.source} /> <span className="text-stone-400">→</span> <Party party={transaction.target} />
      </td>
      <td className={`py-2.5 text-right font-medium whitespace-nowrap tabular ${failed ? 'text-stone-400 line-through' : 'text-brand-900'}`}>
        {formatMoney(transaction.amount, transaction.currency)}
      </td>
      <td className="py-2.5 pl-4 whitespace-nowrap">
        <Badge tone={STATUS_TONE[transaction.status]}>{STATUS_LABELS[transaction.status]}</Badge>
        {transaction.failureReason && (
          <span className="ml-2 text-xs text-stone-500" title={transaction.failureReason}>{failureLabel(transaction.failureReason)}</span>
        )}
      </td>
      <td className="py-2.5 text-stone-600">{transaction.performedBy?.username ?? <span className="text-stone-400">—</span>}</td>
    </tr>
  );
}

/** Deposits have no source and withdrawals no target: money from or to outside the system. */
const Party = ({ party }: { party: AccountParty | null }) =>
  party ? (
    <span title={party.accountNumber}>
      {party.customerName} <span className="text-xs text-stone-400 tabular">{accountTail(party.accountNumber)}</span>
    </span>
  ) : (
    <span className="text-stone-400">dış</span>
  );
