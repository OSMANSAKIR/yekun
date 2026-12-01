import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';

let sequence = 0;

/** Creates a customer with unique identifiers and returns its id. */
export async function createCustomer(app: INestApplication<App>): Promise<string> {
  sequence += 1;
  const res = await request(app.getHttpServer())
    .post('/api/v1/customers')
    .send({
      name: `Customer ${sequence}`,
      email: `customer-${sequence}-${Date.now()}@example.com`,
      nationalId: String(Date.now() * 100 + sequence)
        .slice(-11)
        .padStart(11, '1'),
    })
    .expect(201);
  return (res.body as { id: string }).id;
}

/** Opens an account and optionally funds it with a deposit; returns the account id. */
export async function openAccount(
  app: INestApplication<App>,
  options: { currency?: string; initialBalance?: string; customerId?: string } = {},
): Promise<string> {
  const customerId = options.customerId ?? (await createCustomer(app));
  const res = await request(app.getHttpServer())
    .post(`/api/v1/customers/${customerId}/accounts`)
    .send({ currency: options.currency ?? 'TRY' })
    .expect(201);
  const accountId = (res.body as { id: string }).id;
  if (options.initialBalance) {
    await request(app.getHttpServer())
      .post('/api/v1/transactions/deposits')
      .send({ accountId, amount: options.initialBalance })
      .expect(201);
  }
  return accountId;
}

export async function balanceOf(app: INestApplication<App>, accountId: string): Promise<string> {
  const res = await request(app.getHttpServer()).get(`/api/v1/accounts/${accountId}`).expect(200);
  return (res.body as { balance: string }).balance;
}
