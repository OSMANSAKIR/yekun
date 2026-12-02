import { Customer } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { CustomerSearchQueryDto } from './dto/customer-search-query.dto';
import { CustomersRepository } from './customers.repository';
import { CustomersService } from './customers.service';

const customer: Customer = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ayşe Yılmaz',
  email: 'ayse@example.com',
  nationalId: '10000000146',
  phone: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('CustomersService', () => {
  let repository: jest.Mocked<CustomersRepository>;
  let service: CustomersService;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      update: jest.fn(),
      findById: jest.fn(),
      exists: jest.fn(),
      findPage: jest.fn(),
    } as unknown as jest.Mocked<CustomersRepository>;
    service = new CustomersService(repository);
  });

  it('returns an existing customer', async () => {
    repository.findById.mockResolvedValue(customer);

    await expect(service.getById(customer.id)).resolves.toBe(customer);
  });

  it('throws CUSTOMER_NOT_FOUND for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.getById('missing')).rejects.toMatchObject({
      errorCode: 'CUSTOMER_NOT_FOUND',
    });
  });

  it('does not try to update a customer that does not exist', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.update('missing', { name: 'X' })).rejects.toBeInstanceOf(
      ResourceNotFoundException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('translates page/size into offset/limit and passes the search on', async () => {
    repository.findPage.mockResolvedValue({ items: [], totalItems: 0 });
    const query = Object.assign(new CustomerSearchQueryDto(), { page: 3, size: 10, q: 'yılmaz' });

    await service.list(query);

    expect(repository.findPage).toHaveBeenCalledWith(20, 10, 'yılmaz');
  });
});
