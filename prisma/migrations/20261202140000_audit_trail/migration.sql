-- Audit trail: who performed each money movement and who changed an account's status.

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "performed_by" UUID;

-- CreateTable
CREATE TABLE "account_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "old_status" "AccountStatus" NOT NULL,
    "new_status" "AccountStatus" NOT NULL,
    "changed_by" UUID NOT NULL,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_status_history_account_id_changed_at_idx" ON "account_status_history"("account_id", "changed_at" DESC);

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_performed_by_fkey" FOREIGN KEY ("performed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_status_history" ADD CONSTRAINT "account_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A history line always records a real change.
ALTER TABLE "account_status_history"
  ADD CONSTRAINT "account_status_history_real_change" CHECK ("old_status" <> "new_status");

-- The status history is append-only like the rest of the financial history.
CREATE TRIGGER account_status_history_immutable
  BEFORE UPDATE OR DELETE ON "account_status_history"
  FOR EACH ROW EXECUTE FUNCTION reject_history_modification();

-- performed_by is written once, on insert: add it to the columns a transaction may never change.
CREATE OR REPLACE FUNCTION guard_transaction_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Transaction % is already % and cannot be modified', OLD.reference_no, OLD.status
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF (NEW.id, NEW.reference_no, NEW.type, NEW.amount, NEW.currency, NEW.source_account_id,
      NEW.target_account_id, NEW.idempotency_key, NEW.created_at, NEW.performed_by)
     IS DISTINCT FROM
     (OLD.id, OLD.reference_no, OLD.type, OLD.amount, OLD.currency, OLD.source_account_id,
      OLD.target_account_id, OLD.idempotency_key, OLD.created_at, OLD.performed_by) THEN
    RAISE EXCEPTION 'Only status, failure_reason and completed_at of a transaction can change'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;
