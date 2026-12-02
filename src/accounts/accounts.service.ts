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
import { AccountsRepository, AccountWithOwner, StatusChangeWithUser } from './accounts.repository';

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

  async getByAccountNumber(accountNumber: string): Promise<AccountWithOwner> {
    const account = await this.accounts.findByAccountNumber(accountNumber);
    if (!account) {
      throw new ResourceNotFoundException('Account', accountNumber);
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

  /**
   * Idempotent: setting the current status again changes nothing and records no history. The decision is
   * made on the locked row, so two concurrent requests cannot both record the same change.
   */
  async changeStatus(id: string, status: AccountStatus, changedBy: string): Promise<Account> {
    const account = await this.accounts.changeStatus(id, (locked) =>
      locked.status === status ? null : { newStatus: status, changedBy },
    );
    if (!account) {
      throw new ResourceNotFoundException('Account', id);
    }
    return account;
  }

  async statusHistory(
    id: string,
    query: PaginationQueryDto,
  ): Promise<PageResult<StatusChangeWithUser>> {
    await this.getById(id);
    return this.accounts.findStatusHistoryPage(id, pageOffset(query), query.size);
  }
}
