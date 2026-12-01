import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TransactionHistoryQueryDto } from './transaction-history-query.dto';

const violations = (query: Record<string, string>) =>
  validateSync(plainToInstance(TransactionHistoryQueryDto, query)).map((error) => error.property);

describe('TransactionHistoryQueryDto', () => {
  it('applies defaults and converts query strings', () => {
    const query = plainToInstance(TransactionHistoryQueryDto, { from: '2026-11-01', page: '2' });

    expect(validateSync(query)).toEqual([]);
    expect(query).toMatchObject({ page: 2, size: 20, sort: 'createdAt,desc' });
    expect(query.from).toEqual(new Date('2026-11-01T00:00:00Z'));
  });

  it('accepts a full, consistent filter', () => {
    expect(
      violations({
        from: '2026-11-01',
        to: '2026-12-01',
        type: 'TRANSFER',
        minAmount: '10',
        maxAmount: '10',
        sort: 'amount,asc',
      }),
    ).toEqual([]);
  });

  it('rejects an inverted date range', () => {
    expect(violations({ from: '2026-12-01', to: '2026-11-01' })).toEqual(['to']);
  });

  it('compares amount bounds as decimals, not as strings', () => {
    expect(violations({ minAmount: '9', maxAmount: '10' })).toEqual([]);
    expect(violations({ minAmount: '10.5', maxAmount: '10.25' })).toEqual(['maxAmount']);
  });

  it.each(['status,desc', 'createdAt', 'createdAt,DESC', 'amount;drop table'])(
    'rejects sort=%s (only whitelisted fields)',
    (sort) => {
      expect(violations({ sort })).toEqual(['sort']);
    },
  );

  it('rejects unknown types, invalid dates and oversized pages', () => {
    expect(violations({ type: 'REFUND', from: 'yesterday', size: '500' }).sort()).toEqual([
      'from',
      'size',
      'type',
    ]);
  });
});
