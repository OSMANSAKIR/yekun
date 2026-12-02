import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import TestAgent from 'supertest/lib/agent';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export async function createTestApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return app;
}

/** Supertest agent that sends a valid access token with every request. */
export function authorizedApi(app: INestApplication<App>): TestAgent {
  const token = app.get(JwtService).sign({ sub: 'e2e-user', username: 'e2e' });
  return request.agent(app.getHttpServer()).set('Authorization', `Bearer ${token}`);
}
