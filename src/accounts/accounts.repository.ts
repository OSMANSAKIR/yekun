import { Injectable } from '@nestjs/common';
import { Account, AccountStatus } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';

export interface NewAccount {
  customerId: string;
  currency: string;
  accountNumber: string;
}

@Injectable()
export class AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: NewAccount): Promise<Account> {
    return this.prisma.account.create({ data });
  }

  findById(id: string): Promise<Account | null> {
    return this.prisma.account.findUnique({ where: { id } });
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

  updateStatus(id: string, status: AccountStatus): Promise<Account> {
    return this.prisma.account.update({ where: { id }, data: { status } });
  }
}
