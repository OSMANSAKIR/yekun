import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { ErrorResponseDto } from '../dto/error-response.dto';
import { ResourceNotFoundException } from '../exceptions/resource-not-found.exception';
import { AllExceptionsFilter } from './all-exceptions.filter';

function createHost() {
  const json = jest.fn<void, [ErrorResponseDto]>();
  const status = jest.fn().mockReturnValue({ json });
  const request = { originalUrl: '/api/v1/accounts/42', id: 'corr-1' };
  const host = {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  const sentBody = (): ErrorResponseDto => json.mock.calls[0][0];
  return { host, status, sentBody };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation());

  it('maps an HttpException to the standard error body', () => {
    const { host, status, sentBody } = createHost();

    filter.catch(new NotFoundException('Account not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(sentBody()).toEqual({
      statusCode: 404,
      errorCode: 'NOT_FOUND',
      message: 'Account not found',
      timestamp: expect.any(String) as string,
      path: '/api/v1/accounts/42',
      correlationId: 'corr-1',
    });
  });

  it('uses the specific error code of a domain exception', () => {
    const { host, sentBody } = createHost();

    filter.catch(new ResourceNotFoundException('Account', '42'), host);

    expect(sentBody()).toMatchObject({
      statusCode: 404,
      errorCode: 'ACCOUNT_NOT_FOUND',
      message: 'Account 42 was not found',
    });
  });

  it('exposes validation messages as details', () => {
    const { host, sentBody } = createHost();

    filter.catch(new BadRequestException({ message: ['amount must be positive'] }), host);

    expect(sentBody()).toMatchObject({
      statusCode: 400,
      errorCode: 'VALIDATION_ERROR',
      details: ['amount must be positive'],
    });
  });

  it('reports any bad request (e.g. a malformed path id) as a validation error', () => {
    const { host, sentBody } = createHost();

    filter.catch(new BadRequestException('Validation failed (uuid is expected)'), host);

    expect(sentBody()).toMatchObject({
      errorCode: 'VALIDATION_ERROR',
      message: 'Validation failed (uuid is expected)',
    });
  });

  it('hides internals of unexpected errors and logs them', () => {
    const { host, status, sentBody } = createHost();

    filter.catch(new Error('relation "accounts" does not exist'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(sentBody()).toMatchObject({
      errorCode: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
    expect(Logger.prototype.error).toHaveBeenCalled();
  });
});
