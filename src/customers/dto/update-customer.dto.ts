import { PartialType, PickType } from '@nestjs/swagger';
import { CreateCustomerDto } from './create-customer.dto';

/** The national id identifies the person and is intentionally not updatable. */
export class UpdateCustomerDto extends PartialType(
  PickType(CreateCustomerDto, ['name', 'email', 'phone'] as const),
) {}
