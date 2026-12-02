import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAccount, useChangeAccountStatus, useCustomer } from '../api/hooks';
import { PageHeader } from '../components/Layout';
import { ConfirmDialog } from '../components/Modal';
import { Badge, Button, Card, ErrorAlert, Loading } from '../components/ui';
import { AccountStatement } from '../features/accounts/AccountStatement';
import { StatusHistory } from '../features/accounts/StatusHistory';
import { HistoryTable } from '../features/transactions/HistoryTable';
import { MoneyMovementForm } from '../features/transactions/MoneyMovementForm';
import { accountTail, formatMoney } from '../lib/format';

export function AccountPage() {
  const { accountId = '' } = useParams();
  const { data: account, isPending, error } = useAccount(accountId);
  const customer = useCustomer(account?.customerId ?? '');
  const changeStatus = useChangeAccountStatus(accountId);
  const [copied, setCopied] = useState(false);
  const [confirmingPassive, setConfirmingPassive] = useState(false);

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
                // Passivating blocks all money movements, so it asks first; re-activating does not.
                onClick={() => (active ? setConfirmingPassive(true) : changeStatus.mutate('ACTIVE'))}
              >
                {active ? 'Pasife al' : 'Aktifleştir'}
              </Button>
            </div>
            {changeStatus.error && <div className="mt-3"><ErrorAlert error={changeStatus.error} /></div>}
          </Card>
          {confirmingPassive && (
            <ConfirmDialog
              title="Hesap pasife alınsın mı?"
              confirmLabel="Pasife al"
              danger
              loading={changeStatus.isPending}
              onConfirm={() => changeStatus.mutate('PASSIVE', { onSettled: () => setConfirmingPassive(false) })}
              onCancel={() => setConfirmingPassive(false)}
            >
              <p>
                <span className="font-medium text-brand-900">{account.accountNumber}</span> pasif olunca para gönderemez ve alamaz;
                bu hesaba gelen istekler “Pasif hesap” nedeniyle reddedilip kaydedilir. Bakiye ve geçmiş korunur, hesap istendiğinde
                yeniden aktifleştirilebilir.
              </p>
            </ConfirmDialog>
          )}
          <AccountStatement account={account} />
          <MoneyMovementForm account={account} />
          <StatusHistory accountId={account.id} />
        </div>
        <div className="lg:col-span-2">
          <HistoryTable account={account} />
        </div>
      </div>
    </>
  );
}
