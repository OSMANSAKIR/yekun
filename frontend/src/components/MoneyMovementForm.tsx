import { useState, type FormEvent } from 'react';
import { useMoneyMovement, type MoneyMovement } from '../api/hooks';
import type { Account, Transaction } from '../api/types';
import { formatMoney } from '../lib/format';
import { AccountPicker, NO_ACCOUNT, RecentPayees, type AccountChoice, type Payee } from './AccountPicker';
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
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
      },
    );
  };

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
          {TABS.find((tab) => tab.value === kind)?.label}
        </Button>
      </form>
    </Card>
  );
}
