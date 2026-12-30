-- 0016_freedom_campaign_pledges.sql
-- Non-custodial community pledge & commemorative Freedom Heart supporter registry
-- for the "100 Hearts for Freedom" Librem 5 v2 crowdfunding community campaign.
-- Zero payment is collected or held by Steadwell; all contributions happen directly on puri.sm.

CREATE TABLE IF NOT EXISTS freedom_pledges (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL DEFAULT '100-hearts-for-freedom',
  heartbadge_member_ref TEXT,
  handle TEXT,
  display_name TEXT,
  email TEXT,
  units INTEGER NOT NULL DEFAULT 1,
  pledge_status TEXT NOT NULL DEFAULT 'pledged_intent',
  purism_acknowledged INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_freedom_pledges_campaign
  ON freedom_pledges (campaign_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_freedom_pledges_member
  ON freedom_pledges (campaign_id, heartbadge_member_ref)
  WHERE heartbadge_member_ref IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_freedom_pledges_email
  ON freedom_pledges (campaign_id, email)
  WHERE email IS NOT NULL;
