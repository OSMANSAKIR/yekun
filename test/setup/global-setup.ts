import { execSync } from 'node:child_process';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';

declare global {
  var postgresContainer: StartedPostgreSqlContainer | undefined;
}

/** Starts a throwaway PostgreSQL 16 and applies the real migrations, once per e2e run. */
export default async function globalSetup(): Promise<void> {
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  globalThis.postgresContainer = container;

  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL ??= 'silent';
  process.env.DATABASE_URL = `${container.getConnectionUri()}?connection_limit=20`;

  execSync('npx prisma migrate deploy', { env: process.env, stdio: 'inherit' });
}
