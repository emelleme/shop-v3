-- Add HeartBadge referrer identity fields, admin backfill metadata, and HeartBadge Draw credit state.
ALTER TABLE ambassador_members ADD COLUMN hb_referral_code TEXT;
ALTER TABLE ambassador_members ADD COLUMN display_id TEXT;

ALTER TABLE ambassador_sales ADD COLUMN referrer_input TEXT;
ALTER TABLE ambassador_sales ADD COLUMN referrer_label TEXT;
ALTER TABLE ambassador_sales ADD COLUMN referrer_hb_code TEXT;
ALTER TABLE ambassador_sales ADD COLUMN attribution_source TEXT NOT NULL DEFAULT 'url';
ALTER TABLE ambassador_sales ADD COLUMN hb_credit_status TEXT NOT NULL DEFAULT 'none'
  CHECK (hb_credit_status IN ('none', 'credited', 'reversed'));
ALTER TABLE ambassador_sales ADD COLUMN hb_ledger_id TEXT;
ALTER TABLE ambassador_sales ADD COLUMN hb_lot_id TEXT;
ALTER TABLE ambassador_sales ADD COLUMN hb_credited_at TEXT;
ALTER TABLE ambassador_sales ADD COLUMN hb_reversed_at TEXT;
ALTER TABLE ambassador_sales ADD COLUMN hb_reclaimed_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ambassador_sales ADD COLUMN hb_debt_cents INTEGER NOT NULL DEFAULT 0;

ALTER TABLE ambassador_access_renewals ADD COLUMN hb_credit_status TEXT NOT NULL DEFAULT 'none'
  CHECK (hb_credit_status IN ('none', 'credited', 'reversed'));
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_ledger_id TEXT;
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_lot_id TEXT;
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_credited_at TEXT;
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_reversed_at TEXT;
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_reclaimed_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ambassador_access_renewals ADD COLUMN hb_debt_cents INTEGER NOT NULL DEFAULT 0;
