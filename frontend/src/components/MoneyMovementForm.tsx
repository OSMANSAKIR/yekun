import { useState, type FormEvent } from 'react';
import { useAccount, useCustomer, useMoneyMovement, type MoneyMovement } from '../api/hooks';
import type { Account, Transaction } from '../api/types';
import { accountTail, formatMoney } from '../lib/format';
import { AccountPicker, NO_ACCOUNT, RecentPayees, type AccountChoice, type Payee } from './AccountPicker';
import { ConfirmDialog } from './Modal';
import { Button, Card, ErrorAlert, Field, Input, Segmented } from './ui';

type Kind = MoneyMovement['kind'];
const TABS: { value: Kind; label: string }[] = [
  { value: 'transfers', label: 'Transfer' },
  { value: 'deposits', label: 'Para yatır' },
  { value: 'withdrawals', label: 'Para çek' },
];
// Same rule as the API: positive, at most 15 integer and 4 fractional digits.
const MONEY_AMOUNT = /^(?!0+(\.0+)?$)\d{1,15}(\.\d{1,4})?$/;

/** "250.7500" from the API becomes "250,75" in the input: no float round trip, only text. */
const toInputAmount = (amount: string) =>
  (amount.includes('.') ? amount.replace(/0+$/, '').replace(/\.$/, '') : amount).replace('.', ',');

export function MoneyMovementForm({ account }: { account: Account }) {
  const movement = useMoneyMovement();
  const [kind, setKind] = useState<Kind>('transfers');
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState<AccountChoice>(NO_ACCOUNT);
  const [completed, setCompleted] = useState<Transaction | null>(null);
  const [confirming, setConfirming] = useState(false);
  // One key per logical operation: re-submitting the same form (double click, retry after a network
  // error) reuses it, so the server executes the operation at most once.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const normalizedAmount = amount.trim().replace(',', '.');
  const amountValid = MONEY_AMOUNT.test(normalizedAmount);
  const disabled = account.status !== 'ACTIVE';
  const ready = amountValid && (kind !== 'transfers' || target.accountId !== '');

  const startNewOperation = () => {
    setIdempotencyKey(crypto.randomUUID());
    setCompleted(null);
    movement.reset();
  };

  const pickPayee = (payee: Payee) => {
    setTarget({ customerId: payee.customerId, accountId: payee.accountId });
    setAmount(toInputAmount(payee.amount));
    startNewOperation();
  };

  // Submitting only opens the confirmation; the request (with the same Idempotency-Key) is sent on "Onayla".
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setConfirming(true);
  };

  const execute = () => {
    const request: MoneyMovement =
      kind === 'transfers'
        ? { kind, sourceAccountId: account.id, targetAccountId: target.accountId, amount: normalizedAmount }
        : { kind, accountId: account.id, amount: normalizedAmount };
    movement.mutate(
      { movement: request, idempotencyKey },
      {
        onSuccess: (transaction) => {
          setCompleted(transaction);
          setAmount('');
          setIdempotencyKey(crypto.randomUUID());
        },
        onSettled: () => setConfirming(false),
      },
    );
  };

  const label = TABS.find((tab) => tab.value === kind)!.label;

  return (
    <Card title="Para hareketi">
      <form onSubmit={submit} className="space-y-4">
        <Segmented label="İşlem" options={TABS} value={kind} onChange={(value) => { setKind(value); startNewOperation(); }} />
        {kind === 'transfers' && (
          <>
            <RecentPayees account={account} onPick={pickPayee} />
            <AccountPicker label="Alıcı" value={target} onChange={(choice) => { setTarget(choice); startNewOperation(); }} excludeAccountId={account.id} />
          </>
        )}
        <p className="text-sm text-stone-600">
          Kullanılabilir bakiye: <span className="font-semibold text-brand-900 tabular">{formatMoney(account.balance, account.currency)}</span>
        </p>
        <Field label={`Tutar (${account.currency})`} hint="En fazla 4 ondalık hane; virgül de kullanılabilir">
          <Input
            value={amount}
            onChange={(e) => { setAmount(e.target.value); startNewOperation(); }}
            inputMode="decimal"
            placeholder="250,75"
            aria-invalid={amount !== '' && !amountValid}
            className={amount !== '' && !amountValid ? 'ring-rose-400' : undefined}
            required
          />
        </Field>
        {disabled && <p className="text-sm text-amber-700">Pasif hesapta para hareketi yapılamaz.</p>}
        {movement.error && <ErrorAlert error={movement.error} />}
        {completed && !movement.error && (
          <div role="status" className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800 ring-1 ring-brand-200">
            <p className="font-medium">İşlem başarılı · {formatMoney(completed.amount, completed.currency)}</p>
            <p className="font-mono text-xs text-brand-600">{completed.referenceNo}</p>
          </div>
        )}
        <Button type="submit" variant="accent" className="w-full" loading={movement.isPending} disabled={disabled || !ready}>
          {label}
        </Button>
      </form>
      {confirming && (
        <ConfirmDialog title={`${label} onaylansın mı?`} loading={movement.isPending} onConfirm={execute} onCancel={() => setConfirming(false)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt>İşlem</dt>
            <dd className="font-medium text-brand-900">{label}</dd>
            <dt>Tutar</dt>
            <dd className="text-lg font-semibold text-brand-900 tabular">{formatMoney(normalizedAmount, account.currency)}</dd>
            <dt>Para birimi</dt>
            <dd className="font-medium text-brand-900">{account.currency}</dd>
            <dt>{kind === 'deposits' ? 'Hesap' : 'Kaynak hesap'}</dt>
            <dd className="font-medium text-brand-900 tabular">{account.accountNumber}</dd>
            {kind === 'transfers' && (
              <>
                <dt>Hedef hesap</dt>
                <dd><TargetSummary accountId={target.accountId} /></dd>
              </>
            )}
          </dl>
        </ConfirmDialog>
      )}
    </Card>
  );
}

/** Who receives the money: owner, account number, currency and status, so a wrong pick is caught here. */
function TargetSummary({ accountId }: { accountId: string }) {
  const account = useAccount(accountId);
  const customer = useCustomer(account.data?.customerId ?? '');
  if (!account.data) return <span className="text-stone-400">Yükleniyor…</span>;
  const { accountNumber, currency, status } = account.data;
  return (
    <span className="font-medium text-brand-900">
      {customer.data?.name ?? '…'} · {currency} {accountTail(accountNumber)}
      {status === 'PASSIVE' && <span className="ml-1 text-rose-700">(pasif)</span>}
    </span>
  );
}
