import { Prisma } from '@prisma/client';
import { MAX_TRANSACTION_ATTEMPTS, withTransactionRetry } from './transaction-retry';

const rawQueryError = (postgresCode: string) =>
  new Prisma.PrismaClientKnownRequestError('Raw query failed', {
    code: 'P2010',
    clientVersion: 'test',
    meta: { code: postgresCode },
  });

describe('withTransactionRetry', () => {
  it('retries a deadlock and returns the eventual result', async () => {
    const work = jest.fn().mockRejectedValueOnce(rawQueryError('40P01')).mockResolvedValue('ok');

    await expect(withTransactionRetry(work)).resolves.toBe('ok');
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('gives up after the maximum number of attempts', async () => {
    const work = jest.fn().mockRejectedValue(rawQueryError('40001'));

    await expect(withTransactionRetry(work)).rejects.toThrow('Raw query failed');
    expect(work).toHaveBeenCalledTimes(MAX_TRANSACTION_ATTEMPTS);
  });

  it('does not retry business or other database errors', async () => {
    const work = jest.fn().mockRejectedValue(rawQueryError('23514'));

    await expect(withTransactionRetry(work)).rejects.toThrow();
    expect(work).toHaveBeenCalledTimes(1);
  });
});
