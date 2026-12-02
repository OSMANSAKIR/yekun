import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAccount, useChangeAccountStatus, useCustomer } from '../api/hooks';
import { AccountStatement } from '../components/AccountStatement';
import { HistoryTable } from '../components/HistoryTable';
import { PageHeader } from '../components/Layout';
import { MoneyMovementForm } from '../components/MoneyMovementForm';
import { Badge, Button, Card, ErrorAlert, Loading } from '../components/ui';
import { accountTail, formatMoney } from '../lib/format';

export function AccountPage() {
  const { accountId = '' } = useParams();
  const { data: account, isPending, error } = useAccount(accountId);
  const customer = useCustomer(account?.customerId ?? '');
  const changeStatus = useChangeAccountStatus(accountId);
  const [copied, setCopied] = useState(false);

  if (isPending) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const active = account.status === 'ACTIVE';
  const copyId = async () => {
    await navigator.clipboard.writeText(account.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <PageHeader
        title={`${account.currency} hesabı ${accountTail(account.accountNumber)}`}
        subtitle={account.accountNumber}
        actions={
          customer.data && (
            <Link to={`/customers/${account.customerId}`} className="text-sm font-medium text-brand-700 hover:underline">
              ← {customer.data.name}
            </Link>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-stone-500">Güncel bakiye</p>
              <Badge tone={active ? 'green' : 'slate'}>{active ? 'Aktif' : 'Pasif'}</Badge>
            </div>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-brand-900 tabular">{formatMoney(account.balance, account.currency)}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copyId}>{copied ? 'Kopyalandı ✓' : 'ID’yi kopyala'}</Button>
              <Button
                variant={active ? 'danger' : 'secondary'}
                loading={changeStatus.isPending}
                onClick={() => changeStatus.mutate(active ? 'PASSIVE' : 'ACTIVE')}
              >
                {active ? 'Pasife al' : 'Aktifleştir'}
              </Button>
            </div>
            {changeStatus.error && <div className="mt-3"><ErrorAlert error={changeStatus.error} /></div>}
          </Card>
          <AccountStatement account={account} />
          <MoneyMovementForm account={account} />
        </div>
        <div className="lg:col-span-2">
          <HistoryTable account={account} />
        </div>
      </div>
    </>
  );
}
