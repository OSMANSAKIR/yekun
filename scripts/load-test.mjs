// Dependency-free load test: concurrent transfers against a running API, then a conservation check.
// Usage: THROTTLE_LIMIT=1000000 docker compose up -d && node scripts/load-test.mjs
// Env: BASE_URL (http://localhost:3000), TOTAL (2000), CONCURRENCY (50), ACCOUNTS (10)
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';
const TOTAL = Number(process.env.TOTAL ?? 2000);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 50);
const ACCOUNTS = Number(process.env.ACCOUNTS ?? 10);
const INITIAL_BALANCE = 10_000;

let token;
async function call(method, path, body) {
  const res = await fetch(`${BASE_URL}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function setUp() {
  token = (await call('POST', '/auth/login', { username: 'demo', password: 'Demo123!' })).body.accessToken;
  const runId = Date.now();
  const customer = await call('POST', '/customers', {
    name: 'Load Test',
    email: `load-${runId}@example.com`,
    nationalId: String(runId).slice(-11).padStart(11, '9'),
  });
  const accounts = [];
  for (let i = 0; i < ACCOUNTS; i++) {
    const account = await call('POST', `/customers/${customer.body.id}/accounts`, { currency: 'TRY' });
    await call('POST', '/transactions/deposits', { accountId: account.body.id, amount: String(INITIAL_BALANCE) });
    accounts.push(account.body.id);
  }
  return accounts;
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

async function run() {
  const accounts = await setUp();
  const latencies = [];
  const statuses = {};
  let next = 0;

  const worker = async () => {
    while (next < TOTAL) {
      const i = next++;
      const source = accounts[i % ACCOUNTS];
      const target = accounts[(i + 1 + (i % (ACCOUNTS - 1))) % ACCOUNTS];
      const started = performance.now();
      const { status } = await call('POST', '/transactions/transfers', {
        sourceAccountId: source,
        targetAccountId: target,
        amount: `${(i % 50) + 1}.25`,
      });
      latencies.push(performance.now() - started);
      statuses[status] = (statuses[status] ?? 0) + 1;
    }
  };

  const started = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const seconds = (performance.now() - started) / 1000;

  const balances = await Promise.all(accounts.map((id) => call('GET', `/accounts/${id}`)));
  const total = balances.reduce((sum, { body }) => sum + Number(body.balance), 0);
  latencies.sort((a, b) => a - b);

  console.table({
    requests: TOTAL,
    concurrency: CONCURRENCY,
    accounts: ACCOUNTS,
    'throughput (req/s)': Math.round(TOTAL / seconds),
    'p50 (ms)': Math.round(percentile(latencies, 50)),
    'p95 (ms)': Math.round(percentile(latencies, 95)),
    'p99 (ms)': Math.round(percentile(latencies, 99)),
    statuses: JSON.stringify(statuses),
    'money conserved': total === ACCOUNTS * INITIAL_BALANCE,
  });
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
