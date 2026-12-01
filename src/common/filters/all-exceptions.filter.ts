import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ErrorResponseDto } from '../dto/error-response.dto';
import { DomainException } from '../exceptions/domain.exception';

type ErrorDescription = Pick<ErrorResponseDto, 'statusCode' | 'errorCode' | 'message' | 'details'>;

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const error = this.describe(exception);
    if (error.statusCode >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(exception);
    }

    const body: ErrorResponseDto = {
      ...error,
      timestamp: new Date().toISOString(),
      path: request.originalUrl,
      correlationId: request.id as string, // always a string: see resolveCorrelationId
    };
    response.status(error.statusCode).json(body);
  }

  private describe(exception: unknown): ErrorDescription {
    if (!(exception instanceof HttpException)) {
      // Never leak internals (SQL, stack traces) of unexpected errors to the client.
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        errorCode: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      };
    }

    const statusCode = exception.getStatus();
    const payload = exception.getResponse();
    // ValidationPipe reports every violated constraint as an array in `message`.
    if (typeof payload === 'object' && 'message' in payload && Array.isArray(payload.message)) {
      return {
        statusCode,
        errorCode: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: payload.message.map(String),
      };
    }

    return {
      statusCode,
      errorCode:
        exception instanceof DomainException
          ? exception.errorCode
          : (HttpStatus[statusCode] ?? 'HTTP_ERROR'),
      message: exception.message,
    };
  }
}
