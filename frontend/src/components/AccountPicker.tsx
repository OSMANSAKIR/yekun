import { useAccount, useAllCustomers, useCustomer, useCustomerAccounts, useHistory } from '../api/hooks';
import type { Account, HistoryFilters } from '../api/types';
import { accountTail, formatMoney } from '../lib/format';
import { Field, Select } from './ui';

export interface AccountChoice {
  customerId: string;
  accountId: string;
}

export const NO_ACCOUNT: AccountChoice = { customerId: '', accountId: '' };

const accountOption = (account: Account) =>
  `${account.currency} ${accountTail(account.accountNumber)} · ${formatMoney(account.balance, account.currency)}${account.status === 'PASSIVE' ? ' · pasif' : ''}`;

/** Customer first, then one of their accounts; ids never have to be typed or copied. */
export function AccountPicker({ label, value, onChange, excludeAccountId }: {
  label: string;
  value: AccountChoice;
  onChange: (choice: AccountChoice) => void;
  excludeAccountId?: string;
}) {
  const customers = useAllCustomers();
  const accounts = useCustomerAccounts(value.customerId);
  const sortedCustomers = [...(customers.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} müşteri`}>
        <Select value={value.customerId} onChange={(e) => onChange({ customerId: e.target.value, accountId: '' })} required>
          <option value="">{customers.isPending ? 'Yükleniyor…' : 'Müşteri seçin'}</option>
          {sortedCustomers.map((customer) => (
            <option key={customer.id} value={customer.id}>{customer.name}</option>
          ))}
        </Select>
      </Field>
      <Field label={`${label} hesap`}>
        <Select value={value.accountId} onChange={(e) => onChange({ ...value, accountId: e.target.value })} disabled={value.customerId === ''} required>
          <option value="">{value.customerId !== '' && accounts.isPending ? 'Yükleniyor…' : 'Hesap seçin'}</option>
          {accounts.data?.items.map((account) => (
            <option key={account.id} value={account.id} disabled={account.id === excludeAccountId}>
              {accountOption(account)}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export interface Payee extends AccountChoice {
  amount: string;
}

const RECENT_TRANSFERS: HistoryFilters = { type: 'TRANSFER', sort: 'createdAt,desc', page: 1, size: 50 };
const MAX_PAYEES = 5;

/**
 * Accounts this account recently paid, newest first, with the last amount sent: picking one repeats that
 * payment. Derived from the account's own history, so no saved-payee storage is needed.
 */
export function RecentPayees({ account, onPick }: { account: Account; onPick: (payee: Payee) => void }) {
  const history = useHistory(account.id, RECENT_TRANSFERS);
  const latestByTarget = new Map<string, string>();
  for (const transaction of history.data?.items ?? []) {
    const outgoing = transaction.sourceAccountId === account.id && transaction.status === 'SUCCESS';
    if (outgoing && transaction.targetAccountId && !latestByTarget.has(transaction.targetAccountId)) {
      latestByTarget.set(transaction.targetAccountId, transaction.amount);
    }
  }
  const payees = [...latestByTarget].slice(0, MAX_PAYEES);
  if (payees.length === 0) return null;

  return (
    <div>
      <p className="text-xs font-medium text-stone-600">Son gönderilenler: seçince alıcı ve son tutar forma gelir</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {payees.map(([accountId, amount]) => (
          <PayeeButton key={accountId} accountId={accountId} amount={amount} currency={account.currency} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

function PayeeButton({ accountId, amount, currency, onPick }: { accountId: string; amount: string; currency: string; onPick: (payee: Payee) => void }) {
  const account = useAccount(accountId);
  const customer = useCustomer(account.data?.customerId ?? '');
  if (!account.data || !customer.data) return <span className="h-11 w-36 animate-pulse rounded-lg bg-cream-100" />;

  const { customerId, accountNumber } = account.data;
  return (
    <button
      type="button"
      onClick={() => onPick({ customerId, accountId, amount })}
      className="rounded-lg bg-white px-3 py-1.5 text-left ring-1 ring-cream-200 transition hover:bg-cream-50 hover:ring-brand-300 focus-visible:outline-2 focus-visible:outline-signal-600"
    >
      <span className="block text-sm font-medium text-brand-900">{customer.data.name}</span>
      <span className="block text-[11px] text-stone-500 tabular">
        {accountTail(accountNumber)} · son: {formatMoney(amount, currency)}
      </span>
    </button>
  );
}
