import { Injectable } from '@nestjs/common';
import { AccountsService } from '../accounts/accounts.service';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { pageOffset, PageResult } from '../common/pagination/pagination-query.dto';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { TransactionSearchQueryDto } from './dto/transaction-search-query.dto';
import { TransactionHistoryRepository } from './transaction-history.repository';
import {
  AccountHistoryItem,
  TransactionHistoryFilter,
  TransactionListItem,
  TransactionWithLedger,
} from './transaction.types';

/** The filters shared by the account history and the system-wide search. */
function toFilter(query: TransactionHistoryQueryDto): TransactionHistoryFilter {
  const [sortBy, sortDirection] = query.sort.split(',') as [
    TransactionHistoryFilter['sortBy'],
    TransactionHistoryFilter['sortDirection'],
  ];
  return {
    from: query.from,
    to: query.to,
    type: query.type,
    minAmount: query.minAmount,
    maxAmount: query.maxAmount,
    sortBy,
    sortDirection,
  };
}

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
  ): Promise<PageResult<AccountHistoryItem>> {
    await this.accountsService.getById(accountId);
    return this.history.findPageForAccount(
      accountId,
      toFilter(query),
      pageOffset(query),
      query.size,
    );
  }

  search(query: TransactionSearchQueryDto): Promise<PageResult<TransactionListItem>> {
    const { status, currency, referenceNo } = query;
    return this.history.findPage(
      { ...toFilter(query), status, currency, referenceNo },
      pageOffset(query),
      query.size,
    );
  }

  async getById(id: string): Promise<TransactionWithLedger> {
    const transaction = await this.history.findByIdWithLedger(id);
    if (!transaction) {
      throw new ResourceNotFoundException('Transaction', id);
    }
    return transaction;
  }
}
