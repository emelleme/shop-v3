-- Add Steadwell Bluetooth Mic ($35) accessory available across all packages
INSERT OR REPLACE INTO catalog_items (item_key, sku, name, stripe_product_id, stripe_price_id, unit_amount_cents, shippable, active, updated_at)
VALUES ('mic', 'steadwell-mic', 'Steadwell Bluetooth Mic', 'prod_Vs5IlxSeundm1y', 'price_1UqL7XEXI0uHuSUFme8ujOHA', 3500, 1, 1, datetime('now'));

INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0003_add_bluetooth_mic.sql');
