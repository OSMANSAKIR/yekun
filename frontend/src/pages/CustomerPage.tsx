import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useCustomer, useCustomerAccounts, useOpenAccount } from '../api/hooks';
import { PageHeader } from '../components/Layout';
import { Badge, Button, Card, EmptyState, ErrorAlert, Loading, Select } from '../components/ui';
import { formatMoney } from '../lib/format';

const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];

export function CustomerPage() {
  const { customerId = '' } = useParams();
  const customer = useCustomer(customerId);
  const accounts = useCustomerAccounts(customerId);

  if (customer.isPending) return <Loading />;
  if (customer.error) return <ErrorAlert error={customer.error} />;

  return (
    <>
      <PageHeader title={customer.data.name} subtitle={`${customer.data.email} · TC ${customer.data.nationalId}${customer.data.phone ? ` · ${customer.data.phone}` : ''}`} />
      <Card title="Hesaplar" actions={<OpenAccountForm customerId={customerId} />}>
        {accounts.isPending ? <Loading /> : accounts.error ? <ErrorAlert error={accounts.error} /> : accounts.data.items.length === 0 ? (
          <EmptyState>Bu müşterinin henüz hesabı yok.</EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {accounts.data.items.map((account) => (
              <li key={account.id}>
                <Link to={`/accounts/${account.id}`} className="block rounded-xl p-4 ring-1 ring-stone-200 transition hover:bg-cream-50 hover:ring-brand-300">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-stone-500">{account.accountNumber}</span>
                    <Badge tone={account.status === 'ACTIVE' ? 'green' : 'slate'}>{account.status === 'ACTIVE' ? 'Aktif' : 'Pasif'}</Badge>
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular">{formatMoney(account.balance, account.currency)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function OpenAccountForm({ customerId }: { customerId: string }) {
  const openAccount = useOpenAccount(customerId);
  const [currency, setCurrency] = useState('TRY');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    openAccount.mutate(currency);
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      {openAccount.error && <span className="text-xs text-rose-600">Hesap açılamadı</span>}
      <Select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Para birimi">
        {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
      </Select>
      <Button type="submit" variant="secondary" loading={openAccount.isPending}>Hesap aç</Button>
    </form>
  );
}
