import { Customer } from '@prisma/client';

export class CustomerResponseDto {
  /** @example '11111111-1111-4111-8111-111111111111' */
  id!: string;
  /** @example 'Ayşe Yılmaz' */
  name!: string;
  /** @example 'ayse.yilmaz@example.com' */
  email!: string;
  /** @example '10000000146' */
  nationalId!: string;
  /** @example '+905551112233' */
  phone!: string | null;
  createdAt!: Date;
  updatedAt!: Date;

  static from(this: void, customer: Customer): CustomerResponseDto {
    const { id, name, email, nationalId, phone, createdAt, updatedAt } = customer;
    return { id, name, email, nationalId, phone, createdAt, updatedAt };
  }
}
