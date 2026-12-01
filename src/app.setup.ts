import { INestApplication } from '@nestjs/common';

export const API_PREFIX = 'api/v1';

/** HTTP-level setup shared by main.ts and the e2e tests, so tests exercise the real pipeline. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health'] });
}
