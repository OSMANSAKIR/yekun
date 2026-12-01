import { Injectable } from '@nestjs/common';
import { Transaction } from '@prisma/client';
import { AccountsService } from '../accounts/accounts.service';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { pageOffset, PageResult } from '../common/pagination/pagination-query.dto';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { TransactionHistoryRepository } from './transaction-history.repository';
import { TransactionHistoryFilter, TransactionWithLedger } from './transaction.types';

/** Read side of transactions; money movements live in TransactionsService. */
@Injectable()
export class TransactionHistoryService {
  constructor(
    private readonly history: TransactionHistoryRepository,
    private readonly accountsService: AccountsService,
  ) {}

  async listForAccount(
    accountId: string,
    query: TransactionHistoryQueryDto,
  ): Promise<PageResult<Transaction>> {
    await this.accountsService.getById(accountId);
    const [sortBy, sortDirection] = query.sort.split(',') as [
      TransactionHistoryFilter['sortBy'],
      TransactionHistoryFilter['sortDirection'],
    ];
    const filter: TransactionHistoryFilter = {
      from: query.from,
      to: query.to,
      type: query.type,
      minAmount: query.minAmount,
      maxAmount: query.maxAmount,
      sortBy,
      sortDirection,
    };
    return this.history.findPageForAccount(accountId, filter, pageOffset(query), query.size);
  }

  async getById(id: string): Promise<TransactionWithLedger> {
    const transaction = await this.history.findByIdWithLedger(id);
    if (!transaction) {
      throw new ResourceNotFoundException('Transaction', id);
    }
    return transaction;
  }
}
