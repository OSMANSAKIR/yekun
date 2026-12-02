-- Demo data. Idempotent: fixed ids + ON CONFLICT DO NOTHING, so it is safe to run on every start.
-- Account balances equal the sum of their ledger entries (credits - debits).
BEGIN;

-- Demo operator: username "demo", password "Demo123!" (scrypt hash, see src/auth/password-hasher.ts)
INSERT INTO users (username, password_hash) VALUES
  ('demo', 'scrypt$3fc5576104b54cc4647097b09faef2e8$a92406428af4aaab1c8fcf124aea6574dce64b55203b889f9b971604ad30cfbeede8a0fcd271484da2603f0c3c60e6edb7e01898d89999d7afb61d66bc982ee3')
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

COMMIT;
