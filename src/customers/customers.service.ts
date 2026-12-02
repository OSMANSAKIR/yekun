import { Injectable } from '@nestjs/common';
import { Customer } from '@prisma/client';
import { ResourceNotFoundException } from '../common/exceptions/resource-not-found.exception';
import { pageOffset, PageResult } from '../common/pagination/pagination-query.dto';
import { CustomersRepository } from './customers.repository';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CustomerSearchQueryDto } from './dto/customer-search-query.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly customers: CustomersRepository) {}

  create(dto: CreateCustomerDto): Promise<Customer> {
    return this.customers.create(dto);
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<Customer> {
    await this.getById(id);
    return this.customers.update(id, dto);
  }

  async getById(id: string): Promise<Customer> {
    const customer = await this.customers.findById(id);
    if (!customer) {
      throw new ResourceNotFoundException('Customer', id);
    }
    return customer;
  }

  async assertExists(id: string): Promise<void> {
    if (!(await this.customers.exists(id))) {
      throw new ResourceNotFoundException('Customer', id);
    }
  }

  list(query: CustomerSearchQueryDto): Promise<PageResult<Customer>> {
    return this.customers.findPage(pageOffset(query), query.size, query.q);
  }
}
