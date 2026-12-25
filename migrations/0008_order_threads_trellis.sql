-- Trellis-aligned order matter threads & provenance chain for Steadwell Shop v3.
-- Supports member <-> admin threaded messaging, open-loop tracking, explicit
-- visibility boundaries (shared vs internal), and future CoRA private-context reads.
CREATE TABLE IF NOT EXISTS order_messages (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  member_ref TEXT,
  topic TEXT NOT NULL DEFAULT 'general' CHECK (topic IN ('shipping', 'optical_rx', 'robotics', 'billing', 'access', 'general')),
  sender_role TEXT NOT NULL CHECK (sender_role IN ('member', 'admin', 'system')),
  sender_label TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared', 'internal')),
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  loop_status TEXT NOT NULL DEFAULT 'none' CHECK (loop_status IN ('none', 'open_you_owe', 'open_they_owe', 'resolved')),
  email_sent INTEGER NOT NULL DEFAULT 0,
  email_provider TEXT,
  email_message_id TEXT,
  prev_hash TEXT,
  content_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE INDEX IF NOT EXISTS idx_order_messages_order ON order_messages(order_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_order_messages_member ON order_messages(member_ref, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_messages_loop ON order_messages(loop_status, created_at DESC);
