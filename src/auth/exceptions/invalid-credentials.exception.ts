import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

/** Same error for unknown user and wrong password, so usernames cannot be enumerated. */
export class InvalidCredentialsException extends DomainException {
  constructor() {
    super('INVALID_CREDENTIALS', 'Invalid username or password', HttpStatus.UNAUTHORIZED);
  }
}
