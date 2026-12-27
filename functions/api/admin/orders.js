import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import { inspectShippingAddress } from '../../_lib/trellis-thread.mjs';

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
    `SELECT id, order_number, status, fulfillment_status, stripe_mode, stripe_session_id, stripe_payment_intent_id,
            customer_id, customer_email, customer_name, customer_phone, shipping_name,
            shipping_address_json, shipping_country, items_json, later_items_json, build_json,
            purpose, purpose_note, currency, subtotal_cents, discount_cents, promo_code, promo_codes_json, shipping_cents, tax_cents,
            total_cents, amount_refunded_cents, free_shipping_applied,
            tracking_carrier, tracking_number, tracking_url, shipped_at, delivered_at,
            internal_notes, paid_at, created_at, updated_at
     FROM orders ${where}
     ORDER BY created_at DESC
     LIMIT 250`
  );
  const res = params.length ? await stmt.bind(...params).all() : await stmt.all();

  const orders = (res.results || []).map((row) => {
    let items = [];
    let laterItems = [];
    let shippingAddress = null;
    let build = null;
    try { items = JSON.parse(row.items_json || '[]'); } catch {}
    try { laterItems = JSON.parse(row.later_items_json || '[]'); } catch {}
    try { shippingAddress = row.shipping_address_json ? JSON.parse(row.shipping_address_json) : null; } catch {}
    try { build = row.build_json ? JSON.parse(row.build_json) : null; } catch {}

    const hasShippable = items.some((i) => i.shippable !== false);
    const shipCheck = inspectShippingAddress(shippingAddress, row.shipping_name || row.customer_name, row.customer_phone);
    const shippingEditable = !['shipped', 'delivered', 'canceled'].includes(row.fulfillment_status || 'unfulfilled');

    const meta = {
      hasSightLens: items.some((i) => i.key === 'sight-lens' || i.sku === 'steadwell-sight-lens'),
      rxMode: build?.sightLens?.rxMode || build?.opticalAgentOrder?.rxMode || null,
      hasRxFile: Boolean(build?.sightLens?.rxFile?.dataUrl || build?.opticalAgentOrder?.rxFile?.name),
      isRobotics: build?.kind === 'robotics' || items.some((i) => i.key === 'rp1' || i.key === 'rp1-pro'),
      paymentPlan: build?.paymentPlan || null,
      configuredTotalCents: build?.configuredTotalCents ?? null,
      balanceDueCents: build?.balanceDueCents ?? null,
      hasAccess: Boolean(build?.accessSubscription) || items.some((i) => i.key === 'access' || String(i.sku || '').startsWith('steadwell-access')),
      accessPlan: build?.accessSubscription?.planId || null,
      hasTraining: Boolean(build?.trainingPackage) || items.some((i) => i.key === 'training' || String(i.sku || '').startsWith('steadwell-training-')),
      trainingPackage: build?.trainingPackage?.name || null,
      hasShippable,
      addressComplete: shipCheck.complete,
      missingAddressFields: shipCheck.missingFields,
      shippingEditable,
      heartbadgeHandle: row.heartbadge_handle || build?.heartbadge?.handle || null,
      heartbadgeMemberRef: row.heartbadge_member_ref || build?.heartbadge?.memberRef || null,
    };

    const { build_json: _omitBuild, ...rest } = row;
    return { ...rest, items, laterItems, shippingAddress, meta };
  });

  return Response.json({ orders }, { headers: adminHeaders() });
}
