import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { hashPassword } from '../src/auth/password-hasher';
import { PrismaService } from '../src/prisma/prisma.service';
import { resetDatabase } from './setup/database';
import { createTestApp } from './setup/test-app';

describe('Authentication & hardening (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());
  const login = (username: string, password: string) =>
    api().post('/api/v1/auth/login').send({ username, password });

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    await prisma.user.create({
      data: { username: 'operator', passwordHash: await hashPassword('S3cret-pass') },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('issues a bearer token that grants access to protected endpoints', async () => {
    const res = await login('operator', 'S3cret-pass').expect(200);
    const { accessToken } = res.body as { accessToken: string };

    expect(res.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600 });
    await api().get('/api/v1/customers').set('Authorization', `Bearer ${accessToken}`).expect(200);
  });

  it.each([
    ['a wrong password', 'operator', 'wrong-pass'],
    ['an unknown user', 'nobody', 'S3cret-pass'],
  ])('rejects %s with the same error (no user enumeration)', async (_case, username, password) => {
    const res = await login(username, password).expect(401);

    expect(res.body).toMatchObject({ errorCode: 'INVALID_CREDENTIALS' });
  });

  it.each([
    ['no token', undefined],
    ['a malformed header', 'Token abc'],
    [
      'a forged token',
      `Bearer ${new JwtService().sign({ sub: 'x' }, { secret: 'attacker-secret' })}`,
    ],
  ])('rejects a protected endpoint call with %s', async (_case, authorization) => {
    const req = api().get('/api/v1/customers');
    const res = await (authorization ? req.set('Authorization', authorization) : req).expect(401);

    expect(res.body).toMatchObject({ errorCode: 'UNAUTHORIZED' });
  });

  it('keeps the health check public', async () => {
    await api().get('/health').expect(200);
  });

  it('sends security headers (helmet)', async () => {
    const res = await api().get('/health');

    expect(res.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
    });
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows only configured CORS origins', async () => {
    const allowed = await api().get('/health').set('Origin', 'http://localhost:5173');
    const denied = await api().get('/health').set('Origin', 'https://evil.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rate-limits login attempts against brute force', async () => {
    const freshApp = await createTestApp();
    const attempt = () =>
      request(freshApp.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'operator', password: 'guess' });

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await attempt()).status);
    }
    await freshApp.close();

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });
});
