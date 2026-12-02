import { Injectable } from '@nestjs/common';
import { Customer, Prisma } from '@prisma/client';
import { PageResult } from '../common/pagination/pagination-query.dto';
import { isUniqueViolation } from '../prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerAlreadyExistsException } from './exceptions/customer-already-exists.exception';

/** Prisma puts `contains`/`startsWith` values into LIKE patterns as they are, so LIKE's wildcards are escaped. */
const likeLiteral = (text: string) => text.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class CustomersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.CustomerCreateInput): Promise<Customer> {
    return this.rethrowDuplicates(this.prisma.customer.create({ data }));
  }

  update(id: string, data: Prisma.CustomerUpdateInput): Promise<Customer> {
    return this.rethrowDuplicates(this.prisma.customer.update({ where: { id }, data }));
  }

  findById(id: string): Promise<Customer | null> {
    return this.prisma.customer.findUnique({ where: { id } });
  }

  async exists(id: string): Promise<boolean> {
    const customer = await this.prisma.customer.findUnique({ where: { id }, select: { id: true } });
    return customer !== null;
  }

  /**
   * `search` matches anywhere in the name (ILIKE, case-insensitive) or the beginning of the e-mail
   * (stored lower-cased) or national id. Without a trigram index this is a sequential scan; see §6.
   */
  async findPage(skip: number, take: number, search?: string): Promise<PageResult<Customer>> {
    const literal = search && likeLiteral(search);
    const where: Prisma.CustomerWhereInput | undefined = literal
      ? {
          OR: [
            { name: { contains: literal, mode: 'insensitive' } },
            { email: { startsWith: literal.toLowerCase() } },
            { nationalId: { startsWith: literal } },
          ],
        }
      : undefined;
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, totalItems };
  }

  /** The unique indexes are the source of truth; a pre-check would still race with concurrent requests. */
  private async rethrowDuplicates(query: Promise<Customer>): Promise<Customer> {
    try {
      return await query;
    } catch (error) {
      throw isUniqueViolation(error) ? new CustomerAlreadyExistsException() : error;
    }
  }
}
