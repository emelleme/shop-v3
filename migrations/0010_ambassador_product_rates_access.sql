-- Per-line commission snapshots and first-year Access billing ledger.
ALTER TABLE ambassador_sales ADD COLUMN lines_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE ambassador_sales ADD COLUMN requires_delivery INTEGER NOT NULL DEFAULT 1;
ALTER TABLE ambassador_sales ADD COLUMN requires_invoice INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ambassador_sales ADD COLUMN first_invoice_id TEXT;
ALTER TABLE ambassador_sales ADD COLUMN subscription_id TEXT;
ALTER TABLE ambassador_sales ADD COLUMN subscription_item_id TEXT;
ALTER TABLE ambassador_sales ADD COLUMN access_sku TEXT;
ALTER TABLE ambassador_sales ADD COLUMN access_price_cents INTEGER;
ALTER TABLE ambassador_sales ADD COLUMN access_rate_bps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ambassador_sales ADD COLUMN access_start INTEGER;
ALTER TABLE ambassador_sales ADD COLUMN access_end INTEGER;
ALTER TABLE ambassador_sales ADD COLUMN initial_invoice_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ambassador_sales ADD COLUMN payment_review_required INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ambassador_subscription ON ambassador_sales(subscription_id) WHERE subscription_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ambassador_first_invoice ON ambassador_sales(first_invoice_id) WHERE first_invoice_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ambassador_access_renewals (
  invoice_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES ambassador_sales(order_id),
  payment_intent_id TEXT NOT NULL UNIQUE,
  period_start INTEGER NOT NULL,
  eligible_cents INTEGER NOT NULL CHECK (eligible_cents > 0),
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 1 AND 3500),
  commission_cents INTEGER NOT NULL CHECK (commission_cents > 0),
  paid_at TEXT NOT NULL,
  attributed_at TEXT NOT NULL DEFAULT (datetime('now')),
  amount_refunded_cents INTEGER NOT NULL DEFAULT 0,
  payment_review_required INTEGER NOT NULL DEFAULT 0,
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending', 'approved', 'rejected', 'paid')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  settlement_ref TEXT,
  settled_at TEXT,
  UNIQUE(order_id, period_start)
);
CREATE INDEX IF NOT EXISTS idx_ambassador_renewal_order ON ambassador_access_renewals(order_id, period_start DESC);
