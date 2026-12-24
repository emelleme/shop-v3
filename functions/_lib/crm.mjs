export const FULFILLMENT_STATUSES = ['unfulfilled', 'processing', 'shipped', 'delivered', 'canceled'];

export function sanitizeTrackingUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString();
  } catch {}
  return null;
}

export async function logOrderEvent(db, { orderId, actor = 'system', eventType, summary, data = {} }) {
  if (!db || !orderId) return;
  try {
    await db
      .prepare(
        `INSERT INTO order_events (id, order_id, actor, event_type, summary, data_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(crypto.randomUUID(), orderId, actor, eventType, summary, JSON.stringify(data || {}))
      .run();
  } catch (err) {
    console.warn(JSON.stringify({ event: 'order_event_log_failed', orderId, eventType, message: err.message }));
  }
}

export async function upsertCustomerForOrder(db, { orderId, email, name, phone, shippingCountry }) {
  if (!db || !email || typeof email !== 'string') return null;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  let existing = await db
    .prepare(`SELECT id FROM customers WHERE email = ? LIMIT 1`)
    .bind(normalizedEmail)
    .first();

  let customerId;
  if (existing) {
    customerId = existing.id;
    await db
      .prepare(
        `UPDATE customers
         SET name = COALESCE(NULLIF(?, ''), name),
             phone = COALESCE(NULLIF(?, ''), phone),
             shipping_country = COALESCE(NULLIF(?, ''), shipping_country),
             updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(name || '', phone || '', shippingCountry || '', customerId)
      .run();
  } else {
    customerId = crypto.randomUUID();
    await db
      .prepare(
        `INSERT INTO customers (id, email, name, phone, shipping_country)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(customerId, normalizedEmail, name || null, phone || null, shippingCountry || null)
      .run();
  }

  if (orderId) {
    await db
      .prepare(`UPDATE orders SET customer_id = ? WHERE id = ? AND (customer_id IS NULL OR customer_id = '')`)
      .bind(customerId, orderId)
      .run();
  }

  await db
    .prepare(
      `UPDATE customers
       SET order_count = (
             SELECT COUNT(*) FROM orders WHERE customer_id = ? AND status = 'paid'
           ),
           lifetime_spent_cents = (
             SELECT COALESCE(SUM(total_cents - COALESCE(amount_refunded_cents, 0)), 0)
             FROM orders WHERE customer_id = ? AND status IN ('paid', 'refunded')
           ),
           first_order_at = (
             SELECT MIN(COALESCE(paid_at, created_at)) FROM orders WHERE customer_id = ? AND status IN ('paid', 'refunded')
           ),
           last_order_at = (
             SELECT MAX(COALESCE(paid_at, created_at)) FROM orders WHERE customer_id = ? AND status IN ('paid', 'refunded')
           ),
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .bind(customerId, customerId, customerId, customerId, customerId)
    .run();

  return customerId;
}
