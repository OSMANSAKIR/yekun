import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { ReportPeriod } from './dto/periodic-report-query.dto';
import { ReconciliationRow } from './report.types';
import { ReportsRepository } from './reports.repository';
import { MAX_REPORT_PERIODS, ReportsService } from './reports.service';

const row = (overrides: Partial<ReconciliationRow> = {}): ReconciliationRow => ({
  currency: 'TRY',
  totalBalance: new Prisma.Decimal('1500.0000'),
  ledgerBalance: new Prisma.Decimal('1500.0000'),
  difference: new Prisma.Decimal('0'),
  mismatchedAccounts: 0,
  activeAccounts: 2,
  passiveAccounts: 1,
  ...overrides,
});

describe('ReportsService', () => {
  let repository: jest.Mocked<ReportsRepository>;
  let service: ReportsService;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    repository = {
      periodic: jest.fn(),
      countPeriods: jest.fn(),
      reconciliation: jest.fn(),
    } as unknown as jest.Mocked<ReportsRepository>;
    service = new ReportsService(repository, {} as AccountsService);
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    logError.mockRestore();
  });

  describe('periodic', () => {
    it('asks the database for the date_trunc unit and time zone of the report', async () => {
      repository.countPeriods.mockResolvedValue(12);
      repository.periodic.mockResolvedValue([]);

      await service.periodic(ReportPeriod.Weekly, {}, 'Europe/Istanbul');

      expect(repository.periodic).toHaveBeenCalledWith({
        unit: 'week',
        timezone: 'Europe/Istanbul',
        range: {},
      });
    });

    it('accepts exactly the maximum number of periods', async () => {
      repository.countPeriods.mockResolvedValue(MAX_REPORT_PERIODS);
      repository.periodic.mockResolvedValue([]);

      await expect(service.periodic(ReportPeriod.Daily, {}, 'UTC')).resolves.toEqual([]);
    });

    it('refuses a range with too many periods before generating any series', async () => {
      repository.countPeriods.mockResolvedValue(MAX_REPORT_PERIODS + 1);

      await expect(service.periodic(ReportPeriod.Daily, {}, 'UTC')).rejects.toMatchObject({
        errorCode: 'REPORT_RANGE_TOO_LARGE',
      });
      expect(repository.periodic).not.toHaveBeenCalled();
    });
  });

  describe('reconciliation', () => {
    it('marks a currency balanced when the total and every account match the ledger', async () => {
      repository.reconciliation.mockResolvedValue([row()]);

      const [result] = await service.reconciliation();

      expect(result.balanced).toBe(true);
      expect(logError).not.toHaveBeenCalled();
    });

    it('flags and logs a currency whose stored total differs from the ledger', async () => {
      repository.reconciliation.mockResolvedValue([
        row({ currency: 'USD' }),
        row({
          totalBalance: new Prisma.Decimal('1490'),
          difference: new Prisma.Decimal('-10'),
          mismatchedAccounts: 1,
        }),
      ]);

      const [usd, lira] = await service.reconciliation();

      expect(usd.balanced).toBe(true);
      expect(lira.balanced).toBe(false);
      expect(logError).toHaveBeenCalledWith(
        { currency: 'TRY', difference: '-10', mismatchedAccounts: 1 },
        'Account balances do not match the ledger',
      );
    });

    it('flags errors that cancel out in the total (one account +10, another -10)', async () => {
      repository.reconciliation.mockResolvedValue([row({ mismatchedAccounts: 2 })]);

      const [result] = await service.reconciliation();

      expect(result.difference.isZero()).toBe(true);
      expect(result.balanced).toBe(false);
    });
  });
});
