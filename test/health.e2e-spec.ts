import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp } from './setup/test-app';

describe('Health & error contract (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health reports the database as up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body).toMatchObject({ status: 'ok', info: { database: { status: 'up' } } });
  });

  it('serves the OpenAPI document for every module', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

    expect(Object.keys((res.body as { paths: object }).paths)).toEqual(
      expect.arrayContaining(['/api/v1/customers', '/api/v1/accounts/{id}']),
    );
  });

  it('unknown routes return the standard error body with the caller correlation id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .set('x-correlation-id', 'e2e-trace-1')
      .expect(404);

    expect(res.headers['x-correlation-id']).toBe('e2e-trace-1');
    expect(res.body).toMatchObject({
      statusCode: 404,
      errorCode: 'NOT_FOUND',
      path: '/api/v1/does-not-exist',
      correlationId: 'e2e-trace-1',
    });
  });
});
