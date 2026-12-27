import { logOrderEvent } from '../../../_lib/crm.mjs';
import { readHeartBadgeSession } from '../../../_lib/heartbadge.mjs';
import {
  appendOrderMessage,
  formatShippingAddressLines,
  listOrderMessages,
  sanitizeShippingAddress,
  validateShippingAddressFormat,
} from '../../../_lib/trellis-thread.mjs';
import { buildOpticalAgentPayload, sanitizeSightLens } from '../../../../dist/sight-lenses.mjs';
import { getTrainingEnrollmentForOrder } from '../../../_lib/training.mjs';
import { formatMemberOrder, orderBelongsToMember, parseBuildSafe } from '../orders.js';

const MEMBER_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function handleUpdateMemberOrder({ request, env, orderId, fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  }
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'Connect your HeartBadge first.' }, { status: 401, headers: MEMBER_HEADERS });
  }

  const id = String(orderId || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(id, id)
    .first();
  if (!row || !orderBelongsToMember(row, hb.session.memberRef)) {
    return Response.json({ error: 'Order not found on your HeartBadge account.' }, { status: 404, headers: MEMBER_HEADERS });
  }

  const fulfillmentStatus = row.fulfillment_status || 'unfulfilled';
  if (['shipped', 'delivered', 'canceled'].includes(fulfillmentStatus)) {
    return Response.json(
      { error: `Order is already ${fulfillmentStatus} and can no longer be edited self-service. Reply to your confirmation email for support.` },
      { status: 409, headers: MEMBER_HEADERS }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: MEMBER_HEADERS });
  }

  const build = parseBuildSafe(row.build_json) || {};
  const memberLabel = hb.session.displayId || hb.session.memberRef;
  const actor = `member:${memberLabel}`;
  const updates = Array.isArray(build.customerUpdates) ? [...build.customerUpdates] : [];
  let nextPurposeNote = row.purpose_note || '';
  let nextInternalNotes = row.internal_notes || '';
  let nextShippingName = row.shipping_name;
  let nextCustomerPhone = row.customer_phone;
  let nextShippingAddressJson = row.shipping_address_json;
  let nextShippingCountry = row.shipping_country;
  let shippingUpdated = false;
  const eventSummaries = [];

  // 0. Update shipping details while unfulfilled / processing
  if (body?.shippingName !== undefined) {
    const cleanName = String(body.shippingName || '').trim().slice(0, 120) || null;
    if (cleanName !== row.shipping_name) {
      nextShippingName = cleanName;
      shippingUpdated = true;
    }
  }
  if (body?.customerPhone !== undefined) {
    const cleanPhone = String(body.customerPhone || '').trim().slice(0, 40) || null;
    if (cleanPhone !== row.customer_phone) {
      nextCustomerPhone = cleanPhone;
      shippingUpdated = true;
    }
  }
  if (body?.shippingAddress !== undefined) {
    const cleanAddr = sanitizeShippingAddress(body.shippingAddress);
    if (!cleanAddr) {
      return Response.json({ error: 'Enter street address, city, and postal code to update shipping details.' }, { status: 400, headers: MEMBER_HEADERS });
    }
    const fmtCheck = validateShippingAddressFormat(cleanAddr, body.shippingName ?? row.shipping_name ?? row.customer_name);
    if (!fmtCheck.ok) {
      return Response.json({ error: fmtCheck.errors[0] }, { status: 400, headers: MEMBER_HEADERS });
    }
    const serialized = JSON.stringify(cleanAddr);
    if (serialized !== row.shipping_address_json) {
      nextShippingAddressJson = serialized;
      nextShippingCountry = cleanAddr.country;
      shippingUpdated = true;
    }
  }
  if (shippingUpdated) {
    const addrObj = nextShippingAddressJson ? parseBuildSafe(nextShippingAddressJson) : null;
    const summaryAddr = addrObj ? formatShippingAddressLines(addrObj, nextShippingName || row.customer_name || '') : (nextShippingName || 'Updated');
    eventSummaries.push('Shipping details updated');
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'member_shipping_updated',
      summary: `Member updated shipping details (${addrObj ? `${addrObj.city}, ${addrObj.postal_code}` : 'recipient/phone'}).`,
      data: { shippingName: nextShippingName, shippingCountry: nextShippingCountry },
    });
    try {
      await appendOrderMessage(env.DB, {
        orderId: row.id,
        memberRef: hb.session.memberRef,
        topic: 'shipping',
        senderRole: 'member',
        senderLabel: memberLabel,
        visibility: 'shared',
        subject: 'Updated shipping details',
        body: `Updated destination prior to dispatch:\n${summaryAddr}${nextCustomerPhone ? `\nPhone: ${nextCustomerPhone}` : ''}`,
        loopStatus: 'open_you_owe',
      });
    } catch {}
  }

  // 1. Add delivery / fulfillment / optical note
  if (typeof body?.note === 'string' && body.note.trim()) {
    const cleanNote = body.note.trim().slice(0, 400);
    updates.push({ text: cleanNote, createdAt: new Date().toISOString() });
    nextPurposeNote = [nextPurposeNote, cleanNote].filter(Boolean).join(' | ').slice(0, 600);
    eventSummaries.push(`Member note added: "${cleanNote.slice(0, 140)}"`);
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'member_note_added',
      summary: `Member added order note: ${cleanNote.slice(0, 160)}`,
      data: { note: cleanNote },
    });
    try {
      await appendOrderMessage(env.DB, {
        orderId: row.id,
        memberRef: hb.session.memberRef,
        topic: body?.topic || 'general',
        senderRole: 'member',
        senderLabel: memberLabel,
        visibility: 'shared',
        subject: '',
        body: cleanNote,
        loopStatus: 'open_you_owe',
      });
    } catch {}
  }

  // 2. Attach / update prescription file for custom Sight lenses
  if (body?.rxFile && build?.sightLens) {
    const updatedLens = sanitizeSightLens({
      ...build.sightLens,
      rxMode: 'upload',
      rxFile: body.rxFile,
    });
    if (!updatedLens?.rxFile) {
      return Response.json({ error: 'Invalid prescription file attachment.' }, { status: 400, headers: MEMBER_HEADERS });
    }
    build.sightLens = updatedLens;
    build.opticalAgentOrder = buildOpticalAgentPayload(updatedLens);
    eventSummaries.push(`Prescription attached (${updatedLens.rxFile.name})`);
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'member_rx_uploaded',
      summary: `Member uploaded prescription file (${updatedLens.rxFile.name}) for custom Sight lenses.`,
      data: { fileName: updatedLens.rxFile.name, attached: Boolean(updatedLens.rxFile.dataUrl) },
    });
    try {
      await appendOrderMessage(env.DB, {
        orderId: row.id,
        memberRef: hb.session.memberRef,
        topic: 'optical_rx',
        senderRole: 'member',
        senderLabel: memberLabel,
        visibility: 'shared',
        subject: 'Prescription file attached',
        body: `Attached ${updatedLens.rxFile.name} for custom Cut Lens Halo fabrication.`,
        loopStatus: 'open_you_owe',
      });
    } catch {}
  }

  // 3. Request order cancellation / hold for admin review
  if (body?.action === 'request_cancel') {
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 240) : '';
    build.cancelRequested = {
      at: new Date().toISOString(),
      by: memberLabel,
      reason,
    };
    const stamp = `[Cancel requested by ${memberLabel}${reason ? `: ${reason}` : ''}]`;
    nextInternalNotes = [nextInternalNotes, stamp].filter(Boolean).join('\n').slice(0, 2000);
    eventSummaries.push('Cancellation request submitted for Steadwell review');
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'member_cancel_requested',
      summary: `Member requested order cancellation${reason ? ` (${reason})` : ''}.`,
      data: { reason },
    });
    try {
      await appendOrderMessage(env.DB, {
        orderId: row.id,
        memberRef: hb.session.memberRef,
        topic: 'billing',
        senderRole: 'member',
        senderLabel: memberLabel,
        visibility: 'shared',
        subject: 'Cancellation / hold requested',
        body: reason ? `Requested cancellation/hold before shipment: ${reason}` : 'Requested cancellation/hold before shipment.',
        loopStatus: 'open_you_owe',
      });
    } catch {}
  }

  if (!eventSummaries.length) {
    return Response.json({ error: 'Provide shipping details, a note, prescription file, or cancellation request.' }, { status: 400, headers: MEMBER_HEADERS });
  }

  build.customerUpdates = updates.slice(-15);
  const nextBuildJson = JSON.stringify(build);

  await env.DB.prepare(
    `UPDATE orders
     SET build_json = ?,
         shipping_name = ?,
         customer_phone = ?,
         shipping_address_json = ?,
         shipping_country = ?,
         purpose_note = ?,
         internal_notes = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      nextBuildJson,
      nextShippingName,
      nextCustomerPhone,
      nextShippingAddressJson,
      nextShippingCountry,
      nextPurposeNote,
      nextInternalNotes,
      row.id
    )
    .run();

  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: false });
  const trainingEnrollment = await getTrainingEnrollmentForOrder(env.DB, row.id);
  return Response.json(
    {
      ok: true,
      message: eventSummaries.join(' · '),
      order: formatMemberOrder(
        {
          ...row,
          build_json: nextBuildJson,
          shipping_name: nextShippingName,
          customer_phone: nextCustomerPhone,
          shipping_address_json: nextShippingAddressJson,
          shipping_country: nextShippingCountry,
          purpose_note: nextPurposeNote,
          internal_notes: nextInternalNotes,
        },
        [],
        messages,
        trainingEnrollment
      ),
    },
    { headers: MEMBER_HEADERS }
  );
}

export function onRequestPatch({ request, env, params }) {
  return handleUpdateMemberOrder({ request, env, orderId: params?.id });
}
