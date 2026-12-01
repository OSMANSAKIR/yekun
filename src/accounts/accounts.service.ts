import { Injectable } from '@nestjs/common';
import { Account, AccountStatus } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import {
  pageOffset,
  PageResult,
  PaginationQueryDto,
} from '../common/pagination/pagination-query.dto';
import { CustomersService } from '../customers/customers.service';
import { generateAccountNumber } from './account-number';
import { AccountsRepository } from './accounts.repository';

@Injectable()
export class AccountsService {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly customersService: CustomersService,
  ) {}

  async open(customerId: string, currency: string): Promise<Account> {
    await this.customersService.assertExists(customerId);
    return this.accounts.create({ customerId, currency, accountNumber: generateAccountNumber() });
  }

  async getById(id: string): Promise<Account> {
    const account = await this.accounts.findById(id);
    if (!account) {
      throw new ResourceNotFoundException('Account', id);
    }
    return account;
  }

  async listByCustomer(
    customerId: string,
    query: PaginationQueryDto,
  ): Promise<PageResult<Account>> {
    await this.customersService.assertExists(customerId);
    return this.accounts.findPageByCustomer(customerId, pageOffset(query), query.size);
  }

  /** Idempotent: setting the current status again is a no-op. */
  async changeStatus(id: string, status: AccountStatus): Promise<Account> {
    const account = await this.getById(id);
    return account.status === status ? account : this.accounts.updateStatus(id, status);
  }
}
