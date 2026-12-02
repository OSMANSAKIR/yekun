import { useState } from 'react';
import { Link } from 'react-router';
import { useAccount } from '../api/hooks';
import { PageHeader } from '../components/Layout';
import { Badge, Card, EmptyState } from '../components/ui';
import { AccountPicker, NO_ACCOUNT } from '../features/accounts/AccountPicker';
import { MoneyMovementForm } from '../features/transactions/MoneyMovementForm';
import { formatMoney } from '../lib/format';

export function TransferPage() {
  const [source, setSource] = useState(NO_ACCOUNT);
  const account = useAccount(source.accountId);

  return (
    <>
      <PageHeader title="Para hareketi" subtitle="Hesabı seçin; transfer, yatırma ve çekme aynı formdan yapılır." />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card title="İşlem yapılacak hesap">
            <AccountPicker label="Kaynak" value={source} onChange={setSource} />
          </Card>
          {/* key: a new account starts a fresh form, with its own Idempotency-Key. */}
          {account.data && <MoneyMovementForm key={account.data.id} account={account.data} />}
        </div>
        <div className="lg:col-span-2">
          {account.data ? (
            <Card title="Seçili hesap" actions={<Badge tone={account.data.status === 'ACTIVE' ? 'green' : 'slate'}>{account.data.status === 'ACTIVE' ? 'Aktif' : 'Pasif'}</Badge>}>
              <p className="font-mono text-xs text-stone-500">{account.data.accountNumber}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-brand-900 tabular">{formatMoney(account.data.balance, account.data.currency)}</p>
              <Link to={`/accounts/${account.data.id}`} className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
                Hesap detayı ve geçmiş →
              </Link>
            </Card>
          ) : (
            <Card><EmptyState>Bakiye ve son alıcılar hesap seçilince görünür.</EmptyState></Card>
          )}
        </div>
      </div>
    </>
  );
}
