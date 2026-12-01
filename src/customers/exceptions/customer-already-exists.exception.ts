import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

export class CustomerAlreadyExistsException extends DomainException {
  constructor() {
    super(
      'CUSTOMER_ALREADY_EXISTS',
      'A customer with the same email or national id already exists',
      HttpStatus.CONFLICT,
    );
  }
}
