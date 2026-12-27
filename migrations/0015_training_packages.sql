-- Steadwell Academy training add-on: limited first-come-first-served seats,
-- per-order enrollment tracking, and Steadwell Heart Badge completion credentials.
CREATE TABLE IF NOT EXISTS training_packages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  seats_total INTEGER NOT NULL CHECK (seats_total >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO training_packages (id, name, price_cents, seats_total, active) VALUES
  ('workshop', 'Workshop', 50000, 24, 1),
  ('studio', 'Studio', 100000, 6, 1);

CREATE TABLE IF NOT EXISTS training_enrollments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  package_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'held'
    CHECK (status IN ('held', 'enrolled', 'completed', 'released', 'refunded')),
  member_ref TEXT,
  handle TEXT,
  credential_id TEXT,
  badge_hash TEXT,
  completed_at TEXT,
  badge_issued_at TEXT,
  completed_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_training_enrollments_package
  ON training_enrollments(package_id, status);
CREATE INDEX IF NOT EXISTS idx_training_enrollments_member
  ON training_enrollments(member_ref, created_at DESC);
