import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const status = (url.searchParams.get('status') || '').trim();
  const fulfillment = (url.searchParams.get('fulfillment') || '').trim();
  const mode = (url.searchParams.get('mode') || '').trim();
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();

  const clauses = [];
  const params = [];
  if (status && status !== 'all') {
    clauses.push('status = ?');
    params.push(status);
  }
  if (fulfillment && fulfillment !== 'all') {
    clauses.push('fulfillment_status = ?');
    params.push(fulfillment);
  }
  if (mode && mode !== 'all') {
    clauses.push('stripe_mode = ?');
    params.push(mode);
  }
  if (q) {
    clauses.push("(LOWER(order_number) LIKE ? OR LOWER(COALESCE(customer_email, '')) LIKE ? OR LOWER(COALESCE(customer_name, '')) LIKE ? OR LOWER(COALESCE(tracking_number, '')) LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const stmt = env.DB.prepare(
    `SELECT id, order_number, status, fulfillment_status, stripe_mode, stripe_session_id,
            customer_id, customer_email, customer_name, customer_phone, shipping_name,
            shipping_address_json, shipping_country, items_json, later_items_json,
            purpose, purpose_note, currency, subtotal_cents, discount_cents, promo_code, promo_codes_json, shipping_cents, tax_cents,
            total_cents, amount_refunded_cents, free_shipping_applied,
            tracking_carrier, tracking_number, tracking_url, shipped_at, delivered_at,
            internal_notes, paid_at, created_at, updated_at
     FROM orders ${where}
     ORDER BY created_at DESC
     LIMIT 200`
  );
  const res = params.length ? await stmt.bind(...params).all() : await stmt.all();

  const orders = (res.results || []).map((row) => {
    let items = [];
    let laterItems = [];
    let shippingAddress = null;
    try { items = JSON.parse(row.items_json || '[]'); } catch {}
    try { laterItems = JSON.parse(row.later_items_json || '[]'); } catch {}
    try { shippingAddress = row.shipping_address_json ? JSON.parse(row.shipping_address_json) : null; } catch {}
    return { ...row, items, laterItems, shippingAddress };
  });

  return Response.json({ orders }, { headers: adminHeaders() });
}
