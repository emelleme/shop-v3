-- Add Steadwell Access Private Cloud subscription plans ($6.99/mo & $69.99/yr)
INSERT OR REPLACE INTO catalog_items (item_key, sku, name, stripe_product_id, stripe_price_id, unit_amount_cents, shippable, active, updated_at)
VALUES
  ('access-monthly', 'steadwell-access-monthly', 'Steadwell Access · Private Cloud (Monthly · $6.99/mo)', NULL, NULL, 699, 0, 1, datetime('now')),
  ('access-yearly', 'steadwell-access-yearly', 'Steadwell Access · Private Cloud (Annual · $69.99/yr)', NULL, NULL, 6999, 0, 1, datetime('now'));
