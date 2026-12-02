import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import {
  LIST_INCLUDE,
  TransactionHistoryFilter,
  TransactionListItem,
  TransactionWithLedger,
} from './transaction.types';

@Injectable()
export class TransactionHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * One page of transactions, failed attempts included. With an accountId the OR is served by the
   * (source_account_id, created_at) and (target_account_id, created_at) indexes via a BitmapOr; without
   * one, by the created_at index (and the unique index for a reference number). The account owners and
   * the operator come from LIST_INCLUDE: Prisma loads them with one batched query per relation, not per row.
   */
  async findPage(
    filter: TransactionHistoryFilter,
    skip: number,
    take: number,
  ): Promise<PageResult<TransactionListItem>> {
    const where: Prisma.TransactionWhereInput = {
      ...(filter.accountId && {
        OR: [{ sourceAccountId: filter.accountId }, { targetAccountId: filter.accountId }],
      }),
      status: filter.status,
      currency: filter.currency,
      referenceNo: filter.referenceNo,
      type: filter.type,
      createdAt: { gte: filter.from, lt: filter.to },
      amount: { gte: filter.minAmount, lte: filter.maxAmount },
    };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        skip,
        take,
        // id as tie-breaker keeps pages stable when many rows share the same sort value
        orderBy: [{ [filter.sortBy]: filter.sortDirection }, { id: filter.sortDirection }],
        include: LIST_INCLUDE,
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
