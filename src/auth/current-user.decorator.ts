import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AccessTokenPayload, AuthenticatedRequest } from './jwt-auth.guard';

/**
 * The operator behind the request, taken from the token JwtAuthGuard verified. Controllers pass it on
 * as a plain value, so services never see the HTTP request.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessTokenPayload => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) {
      // Only reachable if a @Public() route asks for the user: a programming error, not a client one.
      throw new UnauthorizedException('No authenticated user on this request');
    }
    return user;
  },
);
