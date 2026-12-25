-- A member owns one opaque share code; checkout snapshots one referral per order.
CREATE TABLE IF NOT EXISTS ambassador_members (
  member_ref TEXT PRIMARY KEY,
  referral_code TEXT NOT NULL UNIQUE,
  handle TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ambassador_sales (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  member_ref TEXT NOT NULL REFERENCES ambassador_members(member_ref),
  eligible_cents INTEGER NOT NULL CHECK (eligible_cents > 0),
  rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 1 AND 3500),
  commission_cents INTEGER NOT NULL CHECK (commission_cents > 0),
  attributed_at TEXT NOT NULL DEFAULT (datetime('now')),
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending', 'approved', 'rejected', 'paid')),
  reviewed_by TEXT,
  reviewed_at TEXT,
  settlement_ref TEXT,
  settled_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ambassador_sales_member ON ambassador_sales(member_ref, attributed_at DESC);
