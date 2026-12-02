import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AccountHistoryItem,
  LIST_INCLUDE,
  TransactionHistoryFilter,
  TransactionListItem,
  TransactionWithLedger,
} from './transaction.types';

const whereOf = (filter: TransactionHistoryFilter): Prisma.TransactionWhereInput => ({
  status: filter.status,
  currency: filter.currency,
  referenceNo: filter.referenceNo,
  type: filter.type,
  createdAt: { gte: filter.from, lt: filter.to },
  amount: { gte: filter.minAmount, lte: filter.maxAmount },
});

// id as tie-breaker keeps pages stable when many rows share the same sort value
const orderOf = (
  filter: TransactionHistoryFilter,
): Prisma.TransactionOrderByWithRelationInput[] => [
  { [filter.sortBy]: filter.sortDirection },
  { id: filter.sortDirection },
];

@Injectable()
export class TransactionHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * One page of transactions of the whole system, failed attempts included. Served by the created_at
   * index (and the unique index for a reference number). The account owners and the operator come from
   * LIST_INCLUDE: Prisma loads them with one batched query per relation, not one per row.
   */
  async findPage(
    filter: TransactionHistoryFilter,
    skip: number,
    take: number,
  ): Promise<PageResult<TransactionListItem>> {
    const where = whereOf(filter);
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        skip,
        take,
        orderBy: orderOf(filter),
        include: LIST_INCLUDE,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return { items, totalItems };
  }

  /**
   * Incoming and outgoing transactions of one account; the OR is served by the (source_account_id,
   * created_at) and (target_account_id, created_at) indexes via a BitmapOr. Each row also carries this
   * account's own ledger line (its balance_after), loaded for the whole page in one more batched query.
   */
  async findPageForAccount(
    accountId: string,
    filter: TransactionHistoryFilter,
    skip: number,
    take: number,
  ): Promise<PageResult<AccountHistoryItem>> {
    const where: Prisma.TransactionWhereInput = {
      ...whereOf(filter),
      OR: [{ sourceAccountId: accountId }, { targetAccountId: accountId }],
    };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        skip,
        take,
        orderBy: orderOf(filter),
        include: {
          ...LIST_INCLUDE,
          ledgerEntries: { where: { accountId }, select: { balanceAfter: true } },
        },
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return { items, totalItems };
  }

  findByIdWithLedger(id: string): Promise<TransactionWithLedger | null> {
    return this.prisma.transaction.findUnique({
      where: { id },
      include: {
        ledgerEntries: { orderBy: { direction: 'asc' } },
        performer: { select: { id: true, username: true } },
      },
    });
  }
}
