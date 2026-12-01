import { AccountStatus, EntryDirection, Prisma } from '@prisma/client';
import { assertSettleable, legsOf } from './settlement-rules';
import { LockedAccount } from './transaction.types';

const SOURCE = 'aaaaaaaa-0000-4000-8000-000000000001';
const TARGET = 'aaaaaaaa-0000-4000-8000-000000000002';

const account = (id: string, overrides: Partial<LockedAccount> = {}): LockedAccount => ({
  id,
  currency: 'TRY',
  balance: new Prisma.Decimal('100.0000'),
  status: AccountStatus.ACTIVE,
  ...overrides,
});

const transfer = (amount: string) => ({
  amount: new Prisma.Decimal(amount),
  currency: 'TRY',
  sourceAccountId: SOURCE,
  targetAccountId: TARGET,
});

/** The errorCode of the domain exception thrown by `fn`, or undefined if it did not throw. */
function errorCodeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return (error as { errorCode?: string }).errorCode;
  }
  return undefined;
}

describe('legsOf', () => {
  it('debits the source before crediting the target', () => {
    expect(legsOf(transfer('1'))).toEqual([
      { accountId: SOURCE, direction: EntryDirection.DEBIT },
      { accountId: TARGET, direction: EntryDirection.CREDIT },
    ]);
  });

  it('has a single credit leg for a deposit', () => {
    expect(legsOf({ sourceAccountId: null, targetAccountId: TARGET })).toEqual([
      { accountId: TARGET, direction: EntryDirection.CREDIT },
    ]);
  });
});

describe('assertSettleable', () => {
  const bothActive = () => [account(SOURCE), account(TARGET)];

  it('accepts a transfer of exactly the available balance', () => {
    expect(errorCodeOf(() => assertSettleable(transfer('100'), bothActive()))).toBeUndefined();
  });

  it('rejects a debit larger than the balance, even by the smallest unit', () => {
    expect(errorCodeOf(() => assertSettleable(transfer('100.0001'), bothActive()))).toBe(
      'INSUFFICIENT_BALANCE',
    );
  });

  it('does not require a balance on the credited account', () => {
    const emptyTarget = account(TARGET, { balance: new Prisma.Decimal(0) });

    expect(
      errorCodeOf(() => assertSettleable(transfer('50'), [account(SOURCE), emptyTarget])),
    ).toBeUndefined();
  });

  it.each([
    ['source', account(SOURCE, { status: AccountStatus.PASSIVE }), account(TARGET)],
    ['target', account(SOURCE), account(TARGET, { status: AccountStatus.PASSIVE })],
  ])('rejects a passive %s account', (_side, source, target) => {
    expect(errorCodeOf(() => assertSettleable(transfer('1'), [source, target]))).toBe(
      'ACCOUNT_NOT_ACTIVE',
    );
  });

  it('rejects a target account in another currency', () => {
    const usdTarget = account(TARGET, { currency: 'USD' });

    expect(errorCodeOf(() => assertSettleable(transfer('1'), [account(SOURCE), usdTarget]))).toBe(
      'CURRENCY_MISMATCH',
    );
  });

  it('reports a locked account that disappeared as not found', () => {
    expect(errorCodeOf(() => assertSettleable(transfer('1'), [account(SOURCE)]))).toBe(
      'ACCOUNT_NOT_FOUND',
    );
  });
});
