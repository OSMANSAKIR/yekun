-- Financial history is append-only:
--   * transactions and ledger_entries rows can never be deleted,
--   * ledger_entries rows can never be changed,
--   * a transaction may change exactly once, from PENDING to a final status,
--     and only its status, failure_reason and completed_at columns.

CREATE FUNCTION reject_history_modification() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table "%" is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

CREATE FUNCTION guard_transaction_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Transaction % is already % and cannot be modified', OLD.reference_no, OLD.status
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF (NEW.id, NEW.reference_no, NEW.type, NEW.amount, NEW.currency, NEW.source_account_id,
      NEW.target_account_id, NEW.idempotency_key, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.reference_no, OLD.type, OLD.amount, OLD.currency, OLD.source_account_id,
      OLD.target_account_id, OLD.idempotency_key, OLD.created_at) THEN
    RAISE EXCEPTION 'Only status, failure_reason and completed_at of a transaction can change'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER transactions_no_delete
  BEFORE DELETE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION reject_history_modification();

CREATE TRIGGER transactions_guard_update
  BEFORE UPDATE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION guard_transaction_update();

CREATE TRIGGER ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION reject_history_modification();
