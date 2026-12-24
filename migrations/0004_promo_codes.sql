-- Product-scoped coupon/promo codes for Steadwell Shop v3
CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  item_key TEXT NOT NULL,
  stripe_coupon_id TEXT,
  stripe_promotion_code_id TEXT,
  discount_type TEXT NOT NULL DEFAULT 'fixed_amount',
  amount_off_cents INTEGER,
  percent_off REAL,
  target_price_cents INTEGER,
  label TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  max_redemptions INTEGER,
  times_redeemed INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_promo_codes_item_key ON promo_codes(item_key);

ALTER TABLE orders ADD COLUMN promo_code TEXT;
ALTER TABLE orders ADD COLUMN promo_codes_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;

INSERT OR REPLACE INTO promo_codes (
  code, item_key, stripe_coupon_id, stripe_promotion_code_id,
  discount_type, amount_off_cents, percent_off, target_price_cents,
  label, active, updated_at
) VALUES (
  'FOUNDER37', 'terminal', 'itUWBWUl', 'promo_1UqLBOEXI0uHuSUF2pQXbLHG',
  'fixed_amount', 20000, NULL, 29900,
  'Founder cost pricing — $299', 1, datetime('now')
);

INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0004_promo_codes.sql');
