-- Versioned legal policy acceptance records stored per order at checkout.
ALTER TABLE orders ADD COLUMN legal_policy_version TEXT;
ALTER TABLE orders ADD COLUMN legal_accepted_at TEXT;
ALTER TABLE orders ADD COLUMN access_terms_accepted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN return_window_days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE orders ADD COLUMN warranty_months INTEGER NOT NULL DEFAULT 12;

CREATE TABLE IF NOT EXISTS policy_acceptances (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id),
  policy_id TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  actor_ref TEXT,
  accepted_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_policy_acceptances_order ON policy_acceptances(order_id);
