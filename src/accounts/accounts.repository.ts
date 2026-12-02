import { Injectable } from '@nestjs/common';
import { Account, AccountStatus, Prisma } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';

export interface NewAccount {
  customerId: string;
  currency: string;
  accountNumber: string;
}

export interface StatusChange {
  newStatus: AccountStatus;
  changedBy: string;
}

export type AccountWithOwner = Prisma.AccountGetPayload<{
  include: { customer: { select: { name: true } } };
}>;

export type StatusChangeWithUser = Prisma.AccountStatusChangeGetPayload<{
  include: { user: { select: { id: true; username: true } } };
}>;

@Injectable()
export class AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: NewAccount): Promise<Account> {
    return this.prisma.account.create({ data });
  }

  findById(id: string): Promise<Account | null> {
    return this.prisma.account.findUnique({ where: { id } });
  }

  findByAccountNumber(accountNumber: string): Promise<AccountWithOwner | null> {
    return this.prisma.account.findUnique({
      where: { accountNumber },
      include: { customer: { select: { name: true } } },
    });
  }

  async findPageByCustomer(
    customerId: string,
    skip: number,
    take: number,
  ): Promise<PageResult<Account>> {
    const where = { customerId };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.account.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.account.count({ where }),
    ]);
    return { items, totalItems };
  }

  /**
   * Locks the account row, lets `plan` decide on the locked (current) state and, if it returns a change,
   * updates the status and appends the history line in the same transaction. Returns null for an unknown
   * account. FOR NO KEY UPDATE is the lock settlement takes too, so a status change and a transfer on the
   * same account queue up: a transfer either settles before passivation or sees PASSIVE.
   */
  changeStatus(
    id: string,
    plan: (locked: Account) => StatusChange | null,
  ): Promise<Account | null> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM accounts WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
      if (!row) {
        return null;
      }
      const locked = await tx.account.findUniqueOrThrow({ where: { id } });
      const change = plan(locked);
      if (!change) {
        return locked;
      }
      await tx.accountStatusChange.create({
        data: {
          accountId: id,
          oldStatus: locked.status,
          newStatus: change.newStatus,
          changedBy: change.changedBy,
        },
      });
      return tx.account.update({ where: { id }, data: { status: change.newStatus } });
    });
  }

  async findStatusHistoryPage(
    accountId: string,
    skip: number,
    take: number,
  ): Promise<PageResult<StatusChangeWithUser>> {
    const where = { accountId };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.accountStatusChange.findMany({
        where,
        skip,
        take,
        orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
        include: { user: { select: { id: true, username: true } } },
      }),
      this.prisma.accountStatusChange.count({ where }),
    ]);
    return { items, totalItems };
  }
}
