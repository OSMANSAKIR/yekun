import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

/**
 * A money movement that violated a business rule. These are recorded as FAILED transactions
 * (failure_reason = errorCode) so failure statistics stay meaningful.
 */
export class TransactionRejectedException extends DomainException {
  constructor(errorCode: string, message: string) {
    super(errorCode, message, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

export class InsufficientBalanceException extends TransactionRejectedException {
  constructor(accountId: string) {
    super('INSUFFICIENT_BALANCE', `Account ${accountId} does not have sufficient balance`);
  }
}

export class AccountNotActiveException extends TransactionRejectedException {
  constructor(accountId: string) {
    super('ACCOUNT_NOT_ACTIVE', `Account ${accountId} is not active`);
  }
}

export class CurrencyMismatchException extends TransactionRejectedException {
  constructor(accountId: string, expected: string, actual: string) {
    super(
      'CURRENCY_MISMATCH',
      `Account ${accountId} holds ${actual} but the transaction is in ${expected}`,
    );
  }
}

/** Rejected before anything is written: the schema cannot even represent such a transfer. */
export class SameAccountTransferException extends DomainException {
  constructor() {
    super(
      'SAME_ACCOUNT_TRANSFER',
      'Source and target accounts must be different',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}

export class DuplicateRequestException extends DomainException {
  constructor() {
    super(
      'DUPLICATE_REQUEST_IN_PROGRESS',
      'A request with this Idempotency-Key is still being processed',
      HttpStatus.CONFLICT,
    );
  }
}

export class IdempotencyKeyReusedException extends DomainException {
  constructor() {
    super(
      'IDEMPOTENCY_KEY_REUSED',
      'This Idempotency-Key was already used for a different request',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}
