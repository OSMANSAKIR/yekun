import { randomUUID } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Params } from 'nestjs-pino';
import { EnvironmentVariables, NodeEnv } from '../../config/env.validation';

export const CORRELATION_ID_HEADER = 'x-correlation-id';
// Client-supplied ids end up in logs, so only accept short, harmless values.
const SAFE_CORRELATION_ID = /^[\w-]{1,64}$/;

export function resolveCorrelationId(req: IncomingMessage, res: ServerResponse): string {
  const incoming = req.headers[CORRELATION_ID_HEADER];
  const id =
    typeof incoming === 'string' && SAFE_CORRELATION_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(CORRELATION_ID_HEADER, id);
  return id;
}

export function buildLoggerOptions(
  env: Pick<EnvironmentVariables, 'LOG_LEVEL' | 'NODE_ENV'>,
): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      genReqId: resolveCorrelationId,
      // Log only what is needed to trace a request; headers (tokens, cookies) never reach the logs.
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      transport:
        env.NODE_ENV === NodeEnv.Development
          ? { target: 'pino-pretty', options: { singleLine: true } }
          : undefined,
    },
  };
}
