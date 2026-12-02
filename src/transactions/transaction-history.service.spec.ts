import { plainToInstance } from 'class-transformer';
import { AccountsService } from '../accounts/accounts.service';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { TransactionSearchQueryDto } from './dto/transaction-search-query.dto';
import { TransactionHistoryRepository } from './transaction-history.repository';
import { TransactionHistoryService } from './transaction-history.service';

const ACCOUNT = 'aaaaaaaa-0000-4000-8000-000000000001';

describe('TransactionHistoryService', () => {
  let repository: jest.Mocked<TransactionHistoryRepository>;
  let accountsService: jest.Mocked<AccountsService>;
  let service: TransactionHistoryService;

  beforeEach(() => {
    repository = {
      findPage: jest.fn().mockResolvedValue({ items: [], totalItems: 0 }),
      findPageForAccount: jest.fn().mockResolvedValue({ items: [], totalItems: 0 }),
      findByIdWithLedger: jest.fn(),
    } as unknown as jest.Mocked<TransactionHistoryRepository>;
    accountsService = { getById: jest.fn() } as unknown as jest.Mocked<AccountsService>;
    service = new TransactionHistoryService(repository, accountsService);
  });

  it('turns the query into a filter, sort and offset', async () => {
    const query = plainToInstance(TransactionHistoryQueryDto, {
      type: 'DEPOSIT',
      minAmount: '5',
      sort: 'amount,asc',
      page: '3',
      size: '10',
    });

    await service.listForAccount(ACCOUNT, query);

    expect(repository.findPageForAccount).toHaveBeenCalledWith(
      ACCOUNT,
      expect.objectContaining({
        type: 'DEPOSIT',
        minAmount: '5',
        sortBy: 'amount',
        sortDirection: 'asc',
      }),
      20,
      10,
    );
  });

  it('does not query history of an unknown account', async () => {
    accountsService.getById.mockRejectedValue(new ResourceNotFoundException('Account', ACCOUNT));

    await expect(
      service.listForAccount(ACCOUNT, new TransactionHistoryQueryDto()),
    ).rejects.toMatchObject({ errorCode: 'ACCOUNT_NOT_FOUND' });
    expect(repository.findPageForAccount).not.toHaveBeenCalled();
  });

  it('searches the whole system with the extra status, currency and reference filters', async () => {
    const query = plainToInstance(TransactionSearchQueryDto, {
      status: 'FAILED',
      currency: 'EUR',
      referenceNo: 'TRX-20261202-00000042',
    });

    await service.search(query);

    expect(repository.findPage).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'FAILED',
        currency: 'EUR',
        referenceNo: 'TRX-20261202-00000042',
        sortBy: 'createdAt',
      }),
      0,
      20,
    );
    expect(repository.findPageForAccount).not.toHaveBeenCalled();
  });

  it('throws TRANSACTION_NOT_FOUND for an unknown id', async () => {
    repository.findByIdWithLedger.mockResolvedValue(null);

    await expect(service.getById('missing')).rejects.toMatchObject({
      errorCode: 'TRANSACTION_NOT_FOUND',
    });
  });
});
