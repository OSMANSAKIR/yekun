import { useState, type FormEvent } from 'react';
import { useAccount, useAccountLookup, useCustomer, useMoneyMovement, type MoneyMovement } from '../../api/hooks';
import type { Account, AccountLookup, Transaction } from '../../api/types';
import { ConfirmDialog } from '../../components/Modal';
import { Button, Card, ErrorAlert, Field, Input, Segmented } from '../../components/ui';
import { accountTail, formatMoney } from '../../lib/format';
import { AccountPicker, NO_ACCOUNT, RecentPayees, type AccountChoice, type Payee } from '../accounts/AccountPicker';

type Kind = MoneyMovement['kind'];
const TABS: { value: Kind; label: string }[] = [
  { value: 'transfers', label: 'Transfer' },
  { value: 'deposits', label: 'Para yatır' },
  { value: 'withdrawals', label: 'Para çek' },
];
// Same rule as the API: positive, at most 15 integer and 4 fractional digits.
const MONEY_AMOUNT = /^(?!0+(\.0+)?$)\d{1,15}(\.\d{1,4})?$/;
const ACCOUNT_NUMBER = /^TR\d{24}$/;

type TargetMode = 'customer' | 'number';
const TARGET_MODES: { value: TargetMode; label: string }[] = [
  { value: 'customer', label: 'Müşteriden seç' },
  { value: 'number', label: 'Hesap numarası ile' },
];

/** "250.7500" from the API becomes "250,75" in the input: no float round trip, only text. */
const toInputAmount = (amount: string) =>
  (amount.includes('.') ? amount.replace(/0+$/, '').replace(/\.$/, '') : amount).replace('.', ',');

export function MoneyMovementForm({ account }: { account: Account }) {
  const movement = useMoneyMovement();
  const [kind, setKind] = useState<Kind>('transfers');
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState<AccountChoice>(NO_ACCOUNT);
  const [targetMode, setTargetMode] = useState<TargetMode>('customer');
  const [accountNumber, setAccountNumber] = useState('');
  const [completed, setCompleted] = useState<Transaction | null>(null);
  const [confirming, setConfirming] = useState(false);
  // One key per logical operation: re-submitting the same form (double click, retry after a network
  // error) reuses it, so the server executes the operation at most once.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const normalizedAmount = amount.trim().replace(',', '.');
  const amountValid = MONEY_AMOUNT.test(normalizedAmount);
  // IBANs are typed in groups of four; the API normalizes the same way.
  const normalizedNumber = accountNumber.replace(/\s+/g, '').toUpperCase();
  const numberValid = ACCOUNT_NUMBER.test(normalizedNumber);
  const lookup = useAccountLookup(normalizedNumber, kind === 'transfers' && targetMode === 'number' && numberValid);
  const targetAccountId = targetMode === 'customer' ? target.accountId : (lookup.data?.id ?? '');
  const disabled = account.status !== 'ACTIVE';
  const ready = amountValid && (kind !== 'transfers' || targetAccountId !== '');

  const startNewOperation = () => {
    setIdempotencyKey(crypto.randomUUID());
    setCompleted(null);
    movement.reset();
  };

  const pickPayee = (payee: Payee) => {
    setTargetMode('customer');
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
        ? { kind, sourceAccountId: account.id, targetAccountId, amount: normalizedAmount }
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
            <Segmented label="Alıcıyı seçme yolu" options={TARGET_MODES} value={targetMode} onChange={(mode) => { setTargetMode(mode); startNewOperation(); }} />
            {targetMode === 'customer' ? (
              <AccountPicker label="Alıcı" value={target} onChange={(choice) => { setTarget(choice); startNewOperation(); }} excludeAccountId={account.id} />
            ) : (
              <div className="space-y-2">
                <Field label="Alıcı hesap numarası (IBAN)" hint="Boşluklu da yazılabilir: TR33 0006 1005 …">
                  <Input
                    value={accountNumber}
                    onChange={(e) => { setAccountNumber(e.target.value); startNewOperation(); }}
                    placeholder="TR33 0006 1005 1978 6457 8413 26"
                    aria-invalid={accountNumber !== '' && !numberValid}
                    className="font-mono text-xs"
                  />
                </Field>
                {numberValid && (lookup.isPending ? <p className="text-xs text-stone-500">Hesap aranıyor…</p> : lookup.error ? (
                  <p className="text-sm text-rose-700">Bu numarayla bir hesap bulunamadı.</p>
                ) : <PayeePreview payee={lookup.data} source={account} />)}
              </div>
            )}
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
                <dd><TargetSummary accountId={targetAccountId} sourceCurrency={account.currency} /></dd>
              </>
            )}
          </dl>
        </ConfirmDialog>
      )}
    </Card>
  );
}

/** Who receives the money: owner, account number, currency and status, so a wrong pick is caught here. */
function TargetSummary({ accountId, sourceCurrency }: { accountId: string; sourceCurrency: string }) {
  const account = useAccount(accountId);
  const customer = useCustomer(account.data?.customerId ?? '');
  if (!account.data) return <span className="text-stone-400">Yükleniyor…</span>;
  const { accountNumber, currency, status } = account.data;
  return (
    <span className="font-medium text-brand-900">
      {customer.data?.name ?? '…'} · {currency} {accountTail(accountNumber)}
      {status === 'PASSIVE' && <span className="ml-1 text-rose-700">(pasif)</span>}
      {currency !== sourceCurrency && <span className="ml-1 text-rose-700">(para birimi farklı)</span>}
    </span>
  );
}

/**
 * The payee found by account number, with what would make the transfer fail spelled out before sending.
 * The server still decides: these are warnings, and a rejected attempt is recorded as FAILED.
 */
function PayeePreview({ payee, source }: { payee: AccountLookup; source: Account }) {
  const warnings = [
    payee.id === source.id && 'Bu, para gönderen hesabın kendisi.',
    payee.currency !== source.currency && `Para birimi farklı (${payee.currency}): transfer yalnızca ${source.currency} hesaplarına yapılabilir.`,
    payee.status === 'PASSIVE' && 'Hesap pasif: para alamaz.',
  ].filter((warning): warning is string => Boolean(warning));
  return (
    <div className={`rounded-lg px-4 py-3 text-sm ring-1 ${warnings.length ? 'bg-amber-50 ring-amber-200' : 'bg-brand-50 ring-brand-200'}`}>
      <p className="font-medium text-brand-900">{payee.customerName}</p>
      <p className="text-xs text-stone-600">
        {payee.currency} · {accountTail(payee.accountNumber)} · {payee.status === 'ACTIVE' ? 'Aktif' : 'Pasif'}
      </p>
      {warnings.map((warning) => <p key={warning} className="mt-1 text-xs font-medium text-amber-800">⚠ {warning}</p>)}
    </div>
  );
}
