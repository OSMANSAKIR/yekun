-- Demo data. Idempotent: fixed ids + ON CONFLICT DO NOTHING, so it is safe to run on every start.
-- Account balances equal the sum of their ledger entries (credits - debits).
BEGIN;

-- Demo operator: username "demo", password "Demo123!" (scrypt hash, see src/auth/password-hasher.ts)
-- Fixed id: tokens issued before a database rebuild keep pointing at the same operator.
INSERT INTO users (id, username, password_hash) VALUES
  ('dddddddd-0000-4000-8000-000000000001', 'demo', 'scrypt$3fc5576104b54cc4647097b09faef2e8$a92406428af4aaab1c8fcf124aea6574dce64b55203b889f9b971604ad30cfbeede8a0fcd271484da2603f0c3c60e6edb7e01898d89999d7afb61d66bc982ee3')
ON CONFLICT (username) DO NOTHING;

INSERT INTO customers (id, name, email, national_id, phone) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Ayşe Yılmaz', 'ayse.yilmaz@example.com', '10000000146', '+905551112233'),
  ('22222222-2222-4222-8222-222222222222', 'Mehmet Demir', 'mehmet.demir@example.com', '20000000292', '+905552223344'),
  ('33333333-3333-4333-8333-333333333333', 'Elif Kaya', 'elif.kaya@example.com', '30000000348', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounts (id, account_number, customer_id, currency, balance, status) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'TR330006100519786457841326', '11111111-1111-4111-8111-111111111111', 'TRY', 7500.0000, 'ACTIVE'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'TR330006100519786457841327', '11111111-1111-4111-8111-111111111111', 'USD', 1300.0000, 'ACTIVE'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'TR330006100519786457841328', '22222222-2222-4222-8222-222222222222', 'TRY', 7500.0000, 'ACTIVE'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'TR330006100519786457841329', '33333333-3333-4333-8333-333333333333', 'TRY', 1000.0000, 'PASSIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO transactions
  (id, type, status, amount, currency, source_account_id, target_account_id, failure_reason, created_at, completed_at)
VALUES
  ('eeeeeeee-0000-4000-8000-000000000001', 'DEPOSIT', 'SUCCESS', 10000, 'TRY', NULL, 'aaaaaaaa-0000-4000-8000-000000000001', NULL, now() - interval '20 days', now() - interval '20 days'),
  ('eeeeeeee-0000-4000-8000-000000000002', 'DEPOSIT', 'SUCCESS', 1500, 'USD', NULL, 'aaaaaaaa-0000-4000-8000-000000000002', NULL, now() - interval '18 days', now() - interval '18 days'),
  ('eeeeeeee-0000-4000-8000-000000000003', 'DEPOSIT', 'SUCCESS', 5000, 'TRY', NULL, 'aaaaaaaa-0000-4000-8000-000000000003', NULL, now() - interval '15 days', now() - interval '15 days'),
  ('eeeeeeee-0000-4000-8000-000000000004', 'DEPOSIT', 'SUCCESS', 1000, 'TRY', NULL, 'aaaaaaaa-0000-4000-8000-000000000004', NULL, now() - interval '12 days', now() - interval '12 days'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'TRANSFER', 'SUCCESS', 2500, 'TRY', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', NULL, now() - interval '6 days', now() - interval '6 days'),
  ('eeeeeeee-0000-4000-8000-000000000006', 'WITHDRAWAL', 'SUCCESS', 200, 'USD', 'aaaaaaaa-0000-4000-8000-000000000002', NULL, NULL, now() - interval '3 days', now() - interval '3 days'),
  ('eeeeeeee-0000-4000-8000-000000000007', 'TRANSFER', 'FAILED', 100, 'TRY', 'aaaaaaaa-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000004', 'ACCOUNT_NOT_ACTIVE', now() - interval '2 days', now() - interval '2 days'),
  ('eeeeeeee-0000-4000-8000-000000000008', 'WITHDRAWAL', 'FAILED', 5000, 'USD', 'aaaaaaaa-0000-4000-8000-000000000002', NULL, 'INSUFFICIENT_BALANCE', now() - interval '1 day', now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO ledger_entries (id, transaction_id, account_id, direction, amount, balance_after, created_at) VALUES
  ('bbbbbbbb-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'CREDIT', 10000, 10000, now() - interval '20 days'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002', 'CREDIT', 1500, 1500, now() - interval '18 days'),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'eeeeeeee-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000003', 'CREDIT', 5000, 5000, now() - interval '15 days'),
  ('bbbbbbbb-0000-4000-8000-000000000004', 'eeeeeeee-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000004', 'CREDIT', 1000, 1000, now() - interval '12 days'),
  ('bbbbbbbb-0000-4000-8000-000000000005', 'eeeeeeee-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000001', 'DEBIT', 2500, 7500, now() - interval '6 days'),
  ('bbbbbbbb-0000-4000-8000-000000000006', 'eeeeeeee-0000-4000-8000-000000000005', 'aaaaaaaa-0000-4000-8000-000000000003', 'CREDIT', 2500, 7500, now() - interval '6 days'),
  ('bbbbbbbb-0000-4000-8000-000000000007', 'eeeeeeee-0000-4000-8000-000000000006', 'aaaaaaaa-0000-4000-8000-000000000002', 'DEBIT', 200, 1300, now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

-- Customers 4–12: 2–4 accounts each, several TRY accounts per customer, EUR next to TRY and USD.
-- Their balances start at zero and are built by the generated activity below.
INSERT INTO customers (id, name, email, national_id, phone, created_at) VALUES
  ('c0000000-0000-4000-8000-000000000004', 'Can Öztürk', 'can.ozturk@example.com', '40400000446', '+905554445566', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000005', 'Zeynep Arslan', 'zeynep.arslan@example.com', '50500000550', '+905555556677', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000006', 'Burak Şahin', 'burak.sahin@example.com', '60600000664', '+905556667788', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000007', 'Selin Aydın', 'selin.aydin@example.com', '70700000778', '+905557778899', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000008', 'Emre Koç', 'emre.koc@example.com', '80800000882', NULL, now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000009', 'Deniz Yıldız', 'deniz.yildiz@example.com', '90900000996', '+905559990011', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000010', 'Hakan Çelik', 'hakan.celik@example.com', '10000000078', '+905550001122', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000011', 'Merve Kurt', 'merve.kurt@example.com', '11000000136', '+905551113344', now() - interval '125 days'),
  ('c0000000-0000-4000-8000-000000000012', 'Oğuz Aksoy', 'oguz.aksoy@example.com', '12000000294', '+905552224455', now() - interval '125 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounts (id, account_number, customer_id, currency, balance, status, created_at)
SELECT format('aaaaaaaa-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid,
       'TR33000610051978645784' || (1325 + n),
       format('c0000000-0000-4000-8000-%s', lpad(customer::text, 12, '0'))::uuid,
       currency, 0, status::"AccountStatus", now() - interval '125 days'
FROM (VALUES
  (5, 4, 'TRY', 'ACTIVE'), (6, 4, 'TRY', 'ACTIVE'), (7, 4, 'USD', 'ACTIVE'), (8, 4, 'EUR', 'ACTIVE'),
  (9, 5, 'TRY', 'ACTIVE'), (10, 5, 'EUR', 'ACTIVE'), (11, 5, 'TRY', 'ACTIVE'),
  (12, 6, 'TRY', 'ACTIVE'), (13, 6, 'USD', 'ACTIVE'),
  (14, 7, 'TRY', 'ACTIVE'), (15, 7, 'TRY', 'ACTIVE'), (16, 7, 'TRY', 'ACTIVE'), (17, 7, 'USD', 'ACTIVE'),
  (18, 8, 'TRY', 'ACTIVE'), (19, 8, 'EUR', 'PASSIVE'),
  (20, 9, 'TRY', 'ACTIVE'), (21, 9, 'USD', 'ACTIVE'), (22, 9, 'EUR', 'ACTIVE'),
  (23, 10, 'TRY', 'ACTIVE'), (24, 10, 'TRY', 'PASSIVE'),
  (25, 11, 'TRY', 'ACTIVE'), (26, 11, 'EUR', 'ACTIVE'), (27, 11, 'USD', 'ACTIVE'),
  (28, 12, 'TRY', 'ACTIVE'), (29, 12, 'TRY', 'ACTIVE')
) AS seeded(n, customer, currency, status)
ON CONFLICT (id) DO NOTHING;

-- A random amount in [low, high) TRY, scaled down for foreign currencies; 2 decimals like real payments.
CREATE OR REPLACE FUNCTION pg_temp.seed_amount(p_currency text, p_low numeric, p_high numeric) RETURNS numeric
LANGUAGE sql AS $fn$
  SELECT round((p_low + random()::numeric * (p_high - p_low)) * CASE WHEN p_currency = 'TRY' THEN 1 ELSE 0.1 END, 2)
$fn$;

-- Records one movement the way the API does: SUCCESS moves the balances and writes one ledger line per
-- leg (debit first), FAILED keeps only the attempt and its reason.
CREATE OR REPLACE FUNCTION pg_temp.seed_movement(
  p_type "TransactionType", p_source uuid, p_target uuid, p_amount numeric, p_currency text, p_failure text,
  p_at timestamptz
) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  tx_id uuid;
  leg record;
BEGIN
  INSERT INTO transactions
    (reference_no, type, status, amount, currency, source_account_id, target_account_id, failure_reason, created_at, completed_at)
  VALUES (
    'TRX-' || to_char(p_at, 'YYYYMMDD') || '-' || lpad(nextval('transaction_reference_seq')::text, 8, '0'),
    p_type, (CASE WHEN p_failure IS NULL THEN 'SUCCESS' ELSE 'FAILED' END)::"TransactionStatus",
    p_amount, p_currency, p_source, p_target, p_failure, p_at, p_at)
  RETURNING id INTO tx_id;

  IF p_failure IS NOT NULL THEN
    RETURN;
  END IF;
  FOR leg IN
    SELECT * FROM (VALUES (1, p_source, 'DEBIT'::"EntryDirection", -p_amount), (2, p_target, 'CREDIT', p_amount))
      AS legs(step, account_id, direction, delta)
    WHERE account_id IS NOT NULL
    ORDER BY step
  LOOP
    WITH updated AS (
      UPDATE accounts SET balance = balance + leg.delta, updated_at = now() WHERE id = leg.account_id RETURNING id, balance
    )
    INSERT INTO ledger_entries (transaction_id, account_id, direction, amount, balance_after, created_at)
    SELECT tx_id, id, leg.direction, p_amount, balance, p_at FROM updated;
  END LOOP;
END
$fn$;

-- About four months of activity for accounts 5–29, applied in time order so balances, ledger lines and
-- balance_after stay consistent, with failed attempts checked in the same order as settlement-rules.ts.
-- Runs once: skipped when that history already exists.
DO $$
DECLARE
  span CONSTANT interval := interval '120 days';
  event_count CONSTANT int := 600;
  ids uuid[];
  active_ids uuid[];
  picked uuid;
  source accounts;
  target accounts;
  roll float8;
  happened_at timestamptz;
  amount numeric;
  failure text;
BEGIN
  IF EXISTS (SELECT 1 FROM ledger_entries WHERE account_id = 'aaaaaaaa-0000-4000-8000-000000000005') THEN
    RETURN;
  END IF;
  PERFORM setseed(0.2026);
  SELECT array_agg(id ORDER BY id), array_agg(id ORDER BY id) FILTER (WHERE status = 'ACTIVE') INTO ids, active_ids
  FROM accounts
  WHERE id BETWEEN 'aaaaaaaa-0000-4000-8000-000000000005' AND 'aaaaaaaa-0000-4000-8000-000000000029';

  -- Opening deposits spread over the three weeks before the period, so no single day dwarfs the rest.
  FOR source IN SELECT * FROM accounts WHERE id = ANY(ids) ORDER BY id LOOP
    PERFORM pg_temp.seed_movement('DEPOSIT', NULL, source.id, pg_temp.seed_amount(source.currency, 5000, 20000),
      source.currency, NULL, now() - span - random() * interval '21 days');
  END LOOP;

  FOR i IN 1..event_count LOOP
    -- Events get denser towards today, so the trend charts have a shape.
    happened_at := now() - span * power(1 - i::float8 / event_count, 1.6);
    roll := random();
    -- Picked outside the query: random() in a WHERE clause is re-evaluated for every row.
    -- Passive accounts are picked now and then only; any attempt on them fails with ACCOUNT_NOT_ACTIVE.
    picked := CASE
      WHEN random() < 0.03 THEN ids[1 + floor(random() * array_length(ids, 1))::int]
      ELSE active_ids[1 + floor(random() * array_length(active_ids, 1))::int]
    END;
    SELECT * INTO source FROM accounts WHERE id = picked;

    IF roll < 0.3 THEN
      amount := pg_temp.seed_amount(source.currency, 500, 15000);
      failure := CASE WHEN source.status <> 'ACTIVE' THEN 'ACCOUNT_NOT_ACTIVE' END;
      PERFORM pg_temp.seed_movement('DEPOSIT', NULL, source.id, amount, source.currency, failure, happened_at);
    ELSIF roll < 0.5 THEN
      amount := pg_temp.seed_amount(source.currency, 100, 6000);
      failure := CASE
        WHEN source.status <> 'ACTIVE' THEN 'ACCOUNT_NOT_ACTIVE'
        WHEN source.balance < amount THEN 'INSUFFICIENT_BALANCE'
      END;
      PERFORM pg_temp.seed_movement('WITHDRAWAL', source.id, NULL, amount, source.currency, failure, happened_at);
    ELSE
      -- Mostly same-currency payees; now and then another currency, which fails like the API would.
      SELECT * INTO target FROM accounts
      WHERE id = ANY(ids) AND id <> source.id AND (currency = source.currency OR random() < 0.02)
        AND (status = 'ACTIVE' OR random() < 0.15)
      ORDER BY random() LIMIT 1;
      amount := pg_temp.seed_amount(source.currency, 50, 8000);
      failure := CASE
        WHEN source.status <> 'ACTIVE' THEN 'ACCOUNT_NOT_ACTIVE'
        WHEN source.balance < amount THEN 'INSUFFICIENT_BALANCE'
        WHEN target.status <> 'ACTIVE' THEN 'ACCOUNT_NOT_ACTIVE'
        WHEN target.currency <> source.currency THEN 'CURRENCY_MISMATCH'
      END;
      PERFORM pg_temp.seed_movement('TRANSFER', source.id, target.id, amount, source.currency, failure, happened_at);
    END IF;
  END LOOP;
END
$$;

COMMIT;
