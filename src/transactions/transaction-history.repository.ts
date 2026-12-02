import { Injectable } from '@nestjs/common';
import { Prisma, Transaction } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionHistoryFilter, TransactionWithLedger } from './transaction.types';

@Injectable()
export class TransactionHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Incoming and outgoing transactions of an account (failed attempts included). The OR is served by
   * the (source_account_id, created_at) and (target_account_id, created_at) indexes via a BitmapOr.
   */
  async findPageForAccount(
    accountId: string,
    filter: TransactionHistoryFilter,
    skip: number,
    take: number,
  ): Promise<PageResult<Transaction>> {
    const where: Prisma.TransactionWhereInput = {
      OR: [{ sourceAccountId: accountId }, { targetAccountId: accountId }],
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
