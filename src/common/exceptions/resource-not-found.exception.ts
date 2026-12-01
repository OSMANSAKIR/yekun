import { HttpStatus } from '@nestjs/common';
import { DomainException } from './domain.exception';

export class ResourceNotFoundException extends DomainException {
  constructor(resource: 'Customer' | 'Account' | 'Transaction', id: string) {
    super(
      `${resource.toUpperCase()}_NOT_FOUND`,
      `${resource} ${id} was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}
