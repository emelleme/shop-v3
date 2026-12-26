-- Independently versioned Ambassador Program agreement acceptance records
-- supporting portable, cryptographically verifiable HeartBadge agreement receipts.
CREATE TABLE IF NOT EXISTS ambassador_agreements (
  id TEXT PRIMARY KEY,
  heartbadge_member_id TEXT NOT NULL,
  program_id TEXT NOT NULL DEFAULT 'steadwell-ambassador',
  agreement_version TEXT NOT NULL,
  agreement_hash TEXT NOT NULL,
  commission_schedule_version TEXT NOT NULL,
  disclosure_policy_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
  credential_id TEXT,
  program_status TEXT NOT NULL DEFAULT 'active'
    CHECK (program_status IN ('active', 'suspended', 'terminated'))
);
CREATE INDEX IF NOT EXISTS idx_ambassador_agreements_member
  ON ambassador_agreements(heartbadge_member_id, accepted_at DESC);
