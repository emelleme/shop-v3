import { logOrderEvent } from '../../../_lib/crm.mjs';
import { readHeartBadgeSession } from '../../../_lib/heartbadge.mjs';
import { buildOpticalAgentPayload, sanitizeSightLens } from '../../../../dist/sight-lenses.mjs';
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
  const actor = `member:${hb.session.displayId || hb.session.memberRef}`;
  const updates = Array.isArray(build.customerUpdates) ? [...build.customerUpdates] : [];
  let nextPurposeNote = row.purpose_note || '';
  let nextInternalNotes = row.internal_notes || '';
  const eventSummaries = [];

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
  }

  // 3. Request order cancellation / hold for admin review
  if (body?.action === 'request_cancel') {
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 240) : '';
    build.cancelRequested = {
      at: new Date().toISOString(),
      by: hb.session.displayId || hb.session.memberRef,
      reason,
    };
    const stamp = `[Cancel requested by ${hb.session.displayId || hb.session.memberRef}${reason ? `: ${reason}` : ''}]`;
    nextInternalNotes = [nextInternalNotes, stamp].filter(Boolean).join('\n').slice(0, 2000);
    eventSummaries.push('Cancellation request submitted for Steadwell review');
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'member_cancel_requested',
      summary: `Member requested order cancellation${reason ? ` (${reason})` : ''}.`,
      data: { reason },
    });
  }

  if (!eventSummaries.length) {
    return Response.json({ error: 'Provide a note, prescription file, or cancellation request.' }, { status: 400, headers: MEMBER_HEADERS });
  }

  build.customerUpdates = updates.slice(-15);
  const nextBuildJson = JSON.stringify(build);

  await env.DB.prepare(
    `UPDATE orders SET build_json = ?, purpose_note = ?, internal_notes = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(nextBuildJson, nextPurposeNote, nextInternalNotes, row.id)
    .run();

  return Response.json(
    {
      ok: true,
      message: eventSummaries.join(' · '),
      order: formatMemberOrder({
        ...row,
        build_json: nextBuildJson,
        purpose_note: nextPurposeNote,
        internal_notes: nextInternalNotes,
      }),
    },
    { headers: MEMBER_HEADERS }
  );
}

export function onRequestPatch({ request, env, params }) {
  return handleUpdateMemberOrder({ request, env, orderId: params?.id });
}
