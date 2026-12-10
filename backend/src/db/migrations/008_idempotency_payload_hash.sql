ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS idempotency_payload_hash CHAR(64);

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS idempotency_payload_hash CHAR(64);
