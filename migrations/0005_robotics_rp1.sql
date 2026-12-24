-- Add RoboParty RP1 & RP1 Pro (Roboto 01) open-source humanoids to active catalog
INSERT OR REPLACE INTO catalog_items (item_key, sku, name, stripe_product_id, stripe_price_id, unit_amount_cents, shippable, active, updated_at)
VALUES
  ('rp1', 'roboparty-rp1', 'Roboto 01 · RP1 (24 DoF Open-Source Humanoid)', NULL, NULL, 4500000, 1, 1, datetime('now')),
  ('rp1-pro', 'roboparty-rp1-pro', 'Roboto 01 · RP1 Pro (30 DoF + Dual RP Hands + Orin NX)', NULL, NULL, 5500000, 1, 1, datetime('now'));

INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0005_robotics_rp1.sql');
