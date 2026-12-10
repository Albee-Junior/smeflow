ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS payments_business_type_idempotency_idx
  ON payments(business_id, payment_type, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
