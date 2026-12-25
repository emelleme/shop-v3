import { adminHeaders, requireAdmin } from '../../../_lib/admin.mjs';
import { FULFILLMENT_STATUSES, logOrderEvent, sanitizeTrackingUrl } from '../../../_lib/crm.mjs';

export async function onRequestGet({ request, env, params }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(params?.id || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(id, id)
    .first();
  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404, headers: adminHeaders() });
  }
  const eventsRes = await env.DB.prepare(
    `SELECT id, actor, event_type, summary, data_json, created_at FROM order_events WHERE order_id = ? ORDER BY created_at DESC`
  )
    .bind(row.id)
    .all();

  let items = [];
  let laterItems = [];
  let shippingAddress = null;
  let build = null;
  try { items = JSON.parse(row.items_json || '[]'); } catch {}
  try { laterItems = JSON.parse(row.later_items_json || '[]'); } catch {}
  try { shippingAddress = row.shipping_address_json ? JSON.parse(row.shipping_address_json) : null; } catch {}
  try { build = JSON.parse(row.build_json || 'null'); } catch {}

  return Response.json(
    {
      order: { ...row, items, laterItems, shippingAddress, build },
      events: eventsRes.results || [],
    },
    { headers: adminHeaders() }
  );
}

export async function onRequestPatch({ request, env, params }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(params?.id || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(id, id)
    .first();
  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404, headers: adminHeaders() });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: adminHeaders() });
  }

  const nextStatus = body.fulfillmentStatus !== undefined ? String(body.fulfillmentStatus) : row.fulfillment_status;
  if (!FULFILLMENT_STATUSES.includes(nextStatus)) {
    return Response.json({ error: `Invalid fulfillmentStatus. Use one of: ${FULFILLMENT_STATUSES.join(', ')}` }, { status: 400, headers: adminHeaders() });
  }

  const trackingCarrier = body.trackingCarrier !== undefined
    ? String(body.trackingCarrier || '').trim().slice(0, 64) || null
    : row.tracking_carrier;
  const trackingNumber = body.trackingNumber !== undefined
    ? String(body.trackingNumber || '').trim().slice(0, 128) || null
    : row.tracking_number;
  const trackingUrlRaw = body.trackingUrl !== undefined ? String(body.trackingUrl || '').trim() : row.tracking_url;
  const trackingUrl = trackingUrlRaw ? sanitizeTrackingUrl(trackingUrlRaw) : null;
  if (body.trackingUrl && !trackingUrl) {
    return Response.json({ error: 'trackingUrl must start with https:// or http://.' }, { status: 400, headers: adminHeaders() });
  }
  const internalNotes = body.internalNotes !== undefined
    ? String(body.internalNotes || '').slice(0, 2000)
    : row.internal_notes;

  await env.DB.prepare(
    `UPDATE orders
     SET fulfillment_status = ?,
         tracking_carrier = ?,
         tracking_number = ?,
         tracking_url = ?,
         internal_notes = ?,
         shipped_at = CASE WHEN ? = 'shipped' THEN COALESCE(shipped_at, datetime('now')) ELSE shipped_at END,
         delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, datetime('now')) ELSE delivered_at END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(nextStatus, trackingCarrier, trackingNumber, trackingUrl, internalNotes, nextStatus, nextStatus, row.id)
    .run();

  const changes = [];
  if (nextStatus !== row.fulfillment_status) changes.push(`status: ${row.fulfillment_status} → ${nextStatus}`);
  if (trackingNumber !== row.tracking_number) changes.push(`tracking: ${trackingNumber || 'cleared'}`);
  if (trackingCarrier !== row.tracking_carrier) changes.push(`carrier: ${trackingCarrier || 'cleared'}`);
  if (internalNotes !== row.internal_notes) changes.push('internal notes updated');

  if (changes.length) {
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor: 'admin',
      eventType: 'fulfillment_updated',
      summary: changes.join(' · '),
      data: { fulfillmentStatus: nextStatus, trackingCarrier, trackingNumber, trackingUrl },
    });
  }

  return onRequestGet({ request, env, params: { id: row.id } });
}
