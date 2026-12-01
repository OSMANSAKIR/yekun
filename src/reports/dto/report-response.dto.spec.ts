import { Prisma } from '@prisma/client';
import { AccountReportDto, CurrencyFlowDto, StatusStatisticsDto } from './report-response.dto';

const decimal = (value: string) => new Prisma.Decimal(value);

describe('report response mapping', () => {
  it('derives the net flow of a currency and formats money as strings', () => {
    const dto = CurrencyFlowDto.from({
      currency: 'TRY',
      totalIn: decimal('1500'),
      totalOut: decimal('100.25'),
      transferVolume: decimal('300'),
      depositCount: 2,
      withdrawalCount: 1,
      transferCount: 1,
    });

    expect(dto).toMatchObject({ totalIn: '1500.0000', totalOut: '100.2500', netFlow: '1399.7500' });
  });

  it('derives the closing balance from the opening balance and the movements', () => {
    const dto = AccountReportDto.from(
      { id: 'acc-1', currency: 'TRY' },
      { from: new Date('2026-11-01T00:00:00Z') },
      {
        openingBalance: decimal('1000'),
        totalIn: decimal('0.5'),
        totalOut: decimal('300'),
        creditCount: 1,
        debitCount: 1,
      },
    );

    expect(dto).toMatchObject({
      openingBalance: '1000.0000',
      closingBalance: '700.5000',
      to: null,
    });
  });

  it('computes success and failure rates over completed transactions only', () => {
    const dto = StatusStatisticsDto.from(
      {},
      [
        { type: 'DEPOSIT', success: 3, failed: 0, pending: 1 },
        { type: 'TRANSFER', success: 1, failed: 2, pending: 0 },
      ],
      [],
    );

    expect(dto).toMatchObject({
      total: 7,
      success: 4,
      failed: 2,
      pending: 1,
      successRate: 0.6667,
      failureRate: 0.3333,
    });
  });

  it('reports no rates when nothing has completed', () => {
    const dto = StatusStatisticsDto.from({}, [], []);

    expect(dto).toMatchObject({ total: 0, successRate: null, failureRate: null });
  });
});
