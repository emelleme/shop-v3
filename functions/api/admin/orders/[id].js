import { adminHeaders, getAdminActor, requireAdmin } from '../../../_lib/admin.mjs';
import { readAmbassadorSale, serializeSale } from '../../../_lib/ambassadors.mjs';
import { FULFILLMENT_STATUSES, logOrderEvent, sanitizeTrackingUrl } from '../../../_lib/crm.mjs';
import { sendSteadwellEmail } from '../../../_lib/email-templates.mjs';
import { getTrainingEnrollmentForOrder } from '../../../_lib/training.mjs';
import {
  buildShippingLabelPayload,
  formatShippingAddressLines,
  inspectShippingAddress,
  listOrderMessages,
  sanitizeShippingAddress,
  summarizeOpenLoopState,
  validateShippingAddressFormat,
} from '../../../_lib/trellis-thread.mjs';

function formatAddrText(addr, name) {
  return formatShippingAddressLines(addr, name);
}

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

  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: true });
  const openLoop = summarizeOpenLoopState(messages);
  const shippingEditable = !['shipped', 'delivered', 'canceled'].includes(row.fulfillment_status || 'unfulfilled');
  const shippingCheck = inspectShippingAddress(shippingAddress, row.shipping_name || row.customer_name, row.customer_phone);
  const shippingLabel = buildShippingLabelPayload({ ...row, items }, shippingAddress);
  const rawSale = await readAmbassadorSale(env.DB, row.id).catch(() => null);
  const ambassadorSale = rawSale ? serializeSale(rawSale, Date.now(), true) : null;
  const training = await getTrainingEnrollmentForOrder(env.DB, row.id);

  return Response.json(
    {
      order: { ...row, items, laterItems, shippingAddress, build, shippingEditable, shippingCheck, shippingLabel, training },
      events: eventsRes.results || [],
      messages,
      openLoop,
      ambassadorSale,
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

  let nextShippingName = row.shipping_name;
  let nextCustomerPhone = row.customer_phone;
  let nextShippingAddrJson = row.shipping_address_json;
  let nextShippingCountry = row.shipping_country;
  let shippingDetailsChanged = false;

  if (body.shippingName !== undefined) {
    const cleanName = String(body.shippingName || '').trim().slice(0, 120) || null;
    if (cleanName !== row.shipping_name) {
      nextShippingName = cleanName;
      shippingDetailsChanged = true;
    }
  }
  if (body.customerPhone !== undefined) {
    const cleanPhone = String(body.customerPhone || '').trim().slice(0, 40) || null;
    if (cleanPhone !== row.customer_phone) {
      nextCustomerPhone = cleanPhone;
      shippingDetailsChanged = true;
    }
  }
  if (body.shippingAddress !== undefined) {
    const cleanAddr = sanitizeShippingAddress(body.shippingAddress);
    if (body.shippingAddress && !cleanAddr) {
      return Response.json({ error: 'Shipping address requires street line 1, city, and postal code.' }, { status: 400, headers: adminHeaders() });
    }
    if (cleanAddr) {
      const fmtCheck = validateShippingAddressFormat(cleanAddr, body.shippingName ?? row.shipping_name ?? row.customer_name);
      if (!fmtCheck.ok) {
        return Response.json({ error: fmtCheck.errors[0] }, { status: 400, headers: adminHeaders() });
      }
    }
    const serialized = cleanAddr ? JSON.stringify(cleanAddr) : null;
    if (serialized !== row.shipping_address_json) {
      nextShippingAddrJson = serialized;
      nextShippingCountry = cleanAddr ? cleanAddr.country : row.shipping_country;
      shippingDetailsChanged = true;
    }
  }

  const wasShippedOrClosed = ['shipped', 'delivered', 'canceled'].includes(row.fulfillment_status || 'unfulfilled');
  if (shippingDetailsChanged && wasShippedOrClosed) {
    return Response.json(
      { error: `Shipping address is locked because this order is already ${row.fulfillment_status}.` },
      { status: 409, headers: adminHeaders() }
    );
  }

  await env.DB.prepare(
    `UPDATE orders
     SET fulfillment_status = ?,
         shipping_name = ?,
         customer_phone = ?,
         shipping_address_json = ?,
         shipping_country = ?,
         tracking_carrier = ?,
         tracking_number = ?,
         tracking_url = ?,
         internal_notes = ?,
         shipped_at = CASE WHEN ? = 'shipped' THEN COALESCE(shipped_at, datetime('now')) ELSE shipped_at END,
         delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, datetime('now')) ELSE delivered_at END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      nextStatus,
      nextShippingName,
      nextCustomerPhone,
      nextShippingAddrJson,
      nextShippingCountry,
      trackingCarrier,
      trackingNumber,
      trackingUrl,
      internalNotes,
      nextStatus,
      nextStatus,
      row.id
    )
    .run();

  const changes = [];
  if (nextStatus !== row.fulfillment_status) changes.push(`status: ${row.fulfillment_status} → ${nextStatus}`);
  if (shippingDetailsChanged) changes.push('shipping details updated');
  if (trackingNumber !== row.tracking_number) changes.push(`tracking: ${trackingNumber || 'cleared'}`);
  if (trackingCarrier !== row.tracking_carrier) changes.push(`carrier: ${trackingCarrier || 'cleared'}`);
  if (internalNotes !== row.internal_notes) changes.push('internal notes updated');

  const actor = await getAdminActor(request, env);
  if (changes.length) {
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'fulfillment_updated',
      summary: changes.join(' · '),
      data: { fulfillmentStatus: nextStatus, trackingCarrier, trackingNumber, trackingUrl },
    });
  }

  let emailResult = null;
  if (body.sendTrackingEmail === true && nextStatus === 'shipped' && row.customer_email) {
    let items = [];
    let shippingAddress = null;
    try { items = JSON.parse(row.items_json || '[]'); } catch {}
    try { shippingAddress = row.shipping_address_json ? JSON.parse(row.shipping_address_json) : null; } catch {}
    try {
      emailResult = await sendSteadwellEmail({
        env,
        to: row.customer_email,
        templateId: 'shipment_tracking',
        data: {
          orderNumber: row.order_number,
          customerName: row.customer_name || row.shipping_name || '',
          carrier: trackingCarrier || 'Carrier',
          trackingNumber: trackingNumber || 'Pending',
          trackingUrl: trackingUrl || '',
          items: items.map((i) => ({
            name: i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name,
            note: i.key === 'sight-lens' ? 'Custom cut Halo lenses fitted in frame' : '',
          })),
          shippingAddress: formatAddrText(shippingAddress, row.shipping_name || row.customer_name),
        },
      });
      await logOrderEvent(env.DB, {
        orderId: row.id,
        actor,
        eventType: emailResult.sent ? 'shipping_email_sent' : 'shipping_email_skipped',
        summary: emailResult.sent
          ? `Tracking email sent to ${row.customer_email} via ${emailResult.provider}`
          : `Tracking email skipped (${emailResult.reason || 'provider not configured'})`,
        data: { to: row.customer_email, provider: emailResult.provider || 'none', sent: Boolean(emailResult.sent) },
      });
    } catch (err) {
      emailResult = { sent: false, reason: err.message || 'Email delivery failed.' };
      await logOrderEvent(env.DB, {
        orderId: row.id,
        actor,
        eventType: 'shipping_email_failed',
        summary: `Tracking email failed for ${row.customer_email}: ${emailResult.reason}`,
        data: { to: row.customer_email },
      });
    }
  }

  const getRes = await onRequestGet({ request, env, params: { id: row.id } });
  if (!emailResult) return getRes;
  const payload = await getRes.json();
  return Response.json({ ...payload, emailResult }, { headers: adminHeaders() });
}
