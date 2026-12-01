import { IncomingMessage, ServerResponse } from 'node:http';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from './logger.options';

function resolveWith(headerValue?: string) {
  const req = { headers: { [CORRELATION_ID_HEADER]: headerValue } } as unknown as IncomingMessage;
  const setHeader = jest.fn();
  const id = resolveCorrelationId(req, { setHeader } as unknown as ServerResponse);
  return { id, setHeader };
}

describe('resolveCorrelationId', () => {
  it('reuses a well-formed incoming correlation id and echoes it back', () => {
    const { id, setHeader } = resolveWith('client-req-123');

    expect(id).toBe('client-req-123');
    expect(setHeader).toHaveBeenCalledWith(CORRELATION_ID_HEADER, 'client-req-123');
  });

  it('generates a uuid when the header is missing', () => {
    expect(resolveWith().id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects ids that could inject content into logs', () => {
    expect(resolveWith('abc\n{"level":"fatal"}').id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
