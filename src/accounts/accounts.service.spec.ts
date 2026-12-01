import { Account, AccountStatus, Prisma } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { CustomersService } from '../customers/customers.service';
import { AccountsRepository } from './accounts.repository';
import { AccountsService } from './accounts.service';

const account: Account = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  accountNumber: 'TR330006100519786457841326',
  customerId: '11111111-1111-4111-8111-111111111111',
  currency: 'TRY',
  balance: new Prisma.Decimal('7500.0000'),
  status: AccountStatus.ACTIVE,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('AccountsService', () => {
  let repository: jest.Mocked<AccountsRepository>;
  let customersService: jest.Mocked<CustomersService>;
  let service: AccountsService;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      findById: jest.fn(),
      findPageByCustomer: jest.fn(),
      updateStatus: jest.fn(),
    } as unknown as jest.Mocked<AccountsRepository>;
    customersService = { assertExists: jest.fn() } as unknown as jest.Mocked<CustomersService>;
    service = new AccountsService(repository, customersService);
  });

  it('opens an account with a generated account number for an existing customer', async () => {
    repository.create.mockResolvedValue(account);

    await service.open(account.customerId, 'TRY');

    expect(repository.create).toHaveBeenCalledWith({
      customerId: account.customerId,
      currency: 'TRY',
      accountNumber: expect.stringMatching(/^TR\d{24}$/) as string,
    });
  });

  it('does not open an account for an unknown customer', async () => {
    customersService.assertExists.mockRejectedValue(
      new ResourceNotFoundException('Customer', 'missing'),
    );

    await expect(service.open('missing', 'TRY')).rejects.toMatchObject({
      errorCode: 'CUSTOMER_NOT_FOUND',
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('throws ACCOUNT_NOT_FOUND for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.getById('missing')).rejects.toMatchObject({
      errorCode: 'ACCOUNT_NOT_FOUND',
    });
  });

  it('changes the status of an account', async () => {
    repository.findById.mockResolvedValue(account);
    repository.updateStatus.mockResolvedValue({ ...account, status: AccountStatus.PASSIVE });

    const updated = await service.changeStatus(account.id, AccountStatus.PASSIVE);

    expect(updated.status).toBe(AccountStatus.PASSIVE);
    expect(repository.updateStatus).toHaveBeenCalledWith(account.id, AccountStatus.PASSIVE);
  });

  it('treats setting the current status again as a no-op', async () => {
    repository.findById.mockResolvedValue(account);

    await expect(service.changeStatus(account.id, AccountStatus.ACTIVE)).resolves.toBe(account);
    expect(repository.updateStatus).not.toHaveBeenCalled();
  });
});
