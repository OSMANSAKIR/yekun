import { Account, AccountStatus, Prisma } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { CustomersService } from '../customers/customers.service';
import { AccountsRepository, StatusChange } from './accounts.repository';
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

const OPERATOR = 'dddddddd-0000-4000-8000-000000000001';

describe('AccountsService', () => {
  let repository: jest.Mocked<AccountsRepository>;
  let customersService: jest.Mocked<CustomersService>;
  let service: AccountsService;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      findById: jest.fn(),
      findByAccountNumber: jest.fn(),
      findPageByCustomer: jest.fn(),
      changeStatus: jest.fn(),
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

  it('throws ACCOUNT_NOT_FOUND for an unknown account number', async () => {
    repository.findByAccountNumber.mockResolvedValue(null);

    await expect(service.getByAccountNumber('TR000000000000000000000000')).rejects.toMatchObject({
      errorCode: 'ACCOUNT_NOT_FOUND',
    });
  });

  describe('changeStatus', () => {
    /** Runs the service's plan against `locked`, like the repository does under the row lock. */
    const planFor = (locked: Account) => {
      let planned: StatusChange | null | undefined;
      repository.changeStatus.mockImplementation((_id, plan) => {
        planned = plan(locked);
        return Promise.resolve(planned ? { ...locked, status: planned.newStatus } : locked);
      });
      return () => planned;
    };

    it('records a history line with the operator when the status changes', async () => {
      const planned = planFor(account);

      const updated = await service.changeStatus(account.id, AccountStatus.PASSIVE, OPERATOR);

      expect(updated.status).toBe(AccountStatus.PASSIVE);
      expect(planned()).toEqual({ newStatus: AccountStatus.PASSIVE, changedBy: OPERATOR });
    });

    it('writes no history when the account already has that status', async () => {
      const planned = planFor(account);

      await expect(
        service.changeStatus(account.id, AccountStatus.ACTIVE, OPERATOR),
      ).resolves.toEqual(account);
      expect(planned()).toBeNull();
    });

    it('throws ACCOUNT_NOT_FOUND for an unknown account', async () => {
      repository.changeStatus.mockResolvedValue(null);

      await expect(
        service.changeStatus('missing', AccountStatus.PASSIVE, OPERATOR),
      ).rejects.toMatchObject({ errorCode: 'ACCOUNT_NOT_FOUND' });
    });
  });
});
