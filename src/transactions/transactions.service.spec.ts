import {
  AccountStatus,
  Prisma,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { InsufficientBalanceException } from './exceptions/transaction.exceptions';
import { TransactionsRepository } from './transactions.repository';
import { TransactionsService } from './transactions.service';

const SOURCE = 'aaaaaaaa-0000-4000-8000-000000000001';
const TARGET = 'aaaaaaaa-0000-4000-8000-000000000002';
const OPERATOR = 'dddddddd-0000-4000-8000-000000000001';
const amount = new Prisma.Decimal('10.00');

const transaction = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'eeeeeeee-0000-4000-8000-000000000001',
  referenceNo: 'TRX-20261202-00000001',
  type: TransactionType.TRANSFER,
  status: TransactionStatus.PENDING,
  amount,
  currency: 'TRY',
  sourceAccountId: SOURCE,
  targetAccountId: TARGET,
  failureReason: null,
  idempotencyKey: 'key-1',
  createdAt: new Date(),
  completedAt: null,
  performedBy: OPERATOR,
  ...overrides,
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

describe('TransactionsService', () => {
  let repository: jest.Mocked<TransactionsRepository>;
  let accountsService: jest.Mocked<AccountsService>;
  let service: TransactionsService;
  const transferRequest = {
    sourceAccountId: SOURCE,
    targetAccountId: TARGET,
    amount,
    performedBy: OPERATOR,
  };

  beforeEach(() => {
    repository = {
      findByIdempotencyKey: jest.fn().mockResolvedValue(null),
      createPending: jest.fn().mockResolvedValue(transaction()),
      settle: jest.fn(),
      markFailed: jest.fn(),
    } as unknown as jest.Mocked<TransactionsRepository>;
    accountsService = {
      getById: jest.fn().mockResolvedValue({ currency: 'TRY', status: AccountStatus.ACTIVE }),
    } as unknown as jest.Mocked<AccountsService>;
    service = new TransactionsService(repository, accountsService);
  });

  it('records the attempt as PENDING in the source currency with its operator, then settles it', async () => {
    const settled = transaction({ status: TransactionStatus.SUCCESS });
    repository.settle.mockResolvedValue(settled);

    await expect(service.transfer(transferRequest)).resolves.toEqual({
      transaction: settled,
      replayed: false,
    });
    expect(repository.createPending).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TransactionType.TRANSFER,
        currency: 'TRY',
        performedBy: OPERATOR,
      }),
    );
  });

  it('rejects a transfer to the same account without touching the database', () => {
    expect(
      errorCodeOf(() => service.transfer({ ...transferRequest, targetAccountId: SOURCE })),
    ).toBe('SAME_ACCOUNT_TRANSFER');
    expect(repository.createPending).not.toHaveBeenCalled();
  });

  it('records a business rule violation as FAILED and rethrows it', async () => {
    repository.settle.mockRejectedValue(new InsufficientBalanceException(SOURCE));

    await expect(service.transfer(transferRequest)).rejects.toMatchObject({
      errorCode: 'INSUFFICIENT_BALANCE',
    });
    expect(repository.markFailed).toHaveBeenCalledWith(transaction().id, 'INSUFFICIENT_BALANCE');
  });

  it('records an unexpected settlement error as a PROCESSING_ERROR failure', async () => {
    repository.settle.mockRejectedValue(new Error('connection lost'));

    await expect(service.transfer(transferRequest)).rejects.toThrow('connection lost');
    expect(repository.markFailed).toHaveBeenCalledWith(transaction().id, 'PROCESSING_ERROR');
  });

  describe('idempotency', () => {
    const withKey = { ...transferRequest, idempotencyKey: 'key-1' };

    it('replays a successful transaction without executing it again', async () => {
      const original = transaction({ status: TransactionStatus.SUCCESS });
      repository.findByIdempotencyKey.mockResolvedValue(original);

      await expect(service.transfer(withKey)).resolves.toEqual({
        transaction: original,
        replayed: true,
      });
      expect(repository.createPending).not.toHaveBeenCalled();
      expect(repository.settle).not.toHaveBeenCalled();
    });

    it('replays the original failure', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(
        transaction({ status: TransactionStatus.FAILED, failureReason: 'INSUFFICIENT_BALANCE' }),
      );

      await expect(service.transfer(withKey)).rejects.toMatchObject({
        errorCode: 'INSUFFICIENT_BALANCE',
      });
    });

    it('reports a request that is still in progress', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(transaction());

      await expect(service.transfer(withKey)).rejects.toMatchObject({
        errorCode: 'DUPLICATE_REQUEST_IN_PROGRESS',
      });
    });

    it('rejects reusing a key for a different amount', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(
        transaction({ status: TransactionStatus.SUCCESS, amount: new Prisma.Decimal('99') }),
      );

      await expect(service.transfer(withKey)).rejects.toMatchObject({
        errorCode: 'IDEMPOTENCY_KEY_REUSED',
      });
    });

    it('replays the winner when a concurrent duplicate claimed the key first', async () => {
      const winner = transaction({ status: TransactionStatus.SUCCESS });
      repository.findByIdempotencyKey.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);
      repository.createPending.mockResolvedValue(null);

      await expect(service.transfer(withKey)).resolves.toEqual({
        transaction: winner,
        replayed: true,
      });
      expect(repository.settle).not.toHaveBeenCalled();
    });
  });
});
