import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
const VALID_KEY = /^[\w-]{1,64}$/;

/** Optional `Idempotency-Key` header; when present it must be a short, safe token (e.g. a UUID). */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined => {
    const key = context.switchToHttp().getRequest<Request>().header(IDEMPOTENCY_KEY_HEADER);
    if (key !== undefined && !VALID_KEY.test(key)) {
      throw new BadRequestException(
        'Idempotency-Key must be 1-64 characters of letters, digits, "-" or "_"',
      );
    }
    return key;
  },
);
