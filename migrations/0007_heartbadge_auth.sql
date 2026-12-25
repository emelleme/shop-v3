-- HeartBadge Connect member attribution and shop-scoped WebAuthn Level 3 passkeys
ALTER TABLE orders ADD COLUMN heartbadge_member_ref TEXT;
ALTER TABLE orders ADD COLUMN heartbadge_handle TEXT;

ALTER TABLE customers ADD COLUMN heartbadge_member_ref TEXT;
ALTER TABLE customers ADD COLUMN heartbadge_handle TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_hb_member_ref ON orders(heartbadge_member_ref, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_hb_member_ref ON customers(heartbadge_member_ref);

CREATE TABLE IF NOT EXISTS member_passkeys (
  credential_id TEXT PRIMARY KEY,
  member_ref TEXT NOT NULL,
  public_key_spki TEXT NOT NULL,
  algorithm INTEGER NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  device_label TEXT NOT NULL DEFAULT 'Personal device',
  transports_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_member_passkeys_member_ref
  ON member_passkeys(member_ref, created_at DESC);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
  challenge_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('register', 'login')),
  member_ref TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expiry
  ON webauthn_challenges(expires_at);

INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0007_heartbadge_auth.sql');
