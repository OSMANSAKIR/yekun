import { HttpException, HttpStatus } from '@nestjs/common';

/** Base class for business rule violations; `errorCode` is the stable, machine-readable contract. */
export abstract class DomainException extends HttpException {
  protected constructor(
    readonly errorCode: string,
    message: string,
    status: HttpStatus,
  ) {
    super(message, status);
  }
}
