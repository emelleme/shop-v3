import { logOrderEvent } from '../../../_lib/crm.mjs';
import { readHeartBadgeSession } from '../../../_lib/heartbadge.mjs';
import { formatMemberOrder, parseBuildSafe } from '../orders.js';

const MEMBER_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function handleClaimMemberOrder({ request, env, fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  }
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'Connect your HeartBadge first.' }, { status: 401, headers: MEMBER_HEADERS });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: MEMBER_HEADERS });
  }

  const orderNumber = String(body?.orderNumber || '').trim().toUpperCase();
  const email = String(body?.email || '').trim().toLowerCase();
  if (!/^SW-[A-Z0-9-]{4,32}$/.test(orderNumber)) {
    return Response.json({ error: 'Enter a valid order number (e.g. SW-2026-XXXXXXXX).' }, { status: 400, headers: MEMBER_HEADERS });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter the email address used at checkout.' }, { status: 400, headers: MEMBER_HEADERS });
  }

  const row = await env.DB.prepare(`SELECT * FROM orders WHERE UPPER(order_number) = ? LIMIT 1`)
    .bind(orderNumber)
    .first();
  if (!row || !row.customer_email || row.customer_email.trim().toLowerCase() !== email) {
    return Response.json(
      { error: 'No matching order found for that order number and checkout email.' },
      { status: 404, headers: MEMBER_HEADERS }
    );
  }

  const build = parseBuildSafe(row.build_json) || {};
  const existingRef = row.heartbadge_member_ref || build?.heartbadge?.memberRef || null;
  if (existingRef && existingRef !== hb.session.memberRef) {
    return Response.json(
      { error: 'This order is already linked to a different HeartBadge account.' },
      { status: 409, headers: MEMBER_HEADERS }
    );
  }

  const nextBuild = {
    ...build,
    heartbadge: {
      memberRef: hb.session.memberRef,
      handle: hb.session.handle || hb.session.displayId || null,
      displayId: hb.session.displayId || null,
      linkedAt: new Date().toISOString(),
    },
  };

  await env.DB.prepare(`UPDATE orders SET build_json = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(JSON.stringify(nextBuild), row.id)
    .run();
  await env.DB.prepare(`UPDATE orders SET heartbadge_member_ref = ?, heartbadge_handle = ? WHERE id = ?`)
    .bind(hb.session.memberRef, hb.session.handle || hb.session.displayId || null, row.id)
    .run()
    .catch(() => {});

  if (existingRef !== hb.session.memberRef) {
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor: `member:${hb.session.displayId || hb.session.memberRef}`,
      eventType: 'order_claimed_heartbadge',
      summary: `Order linked to HeartBadge member ${hb.session.displayId || hb.session.memberRef}.`,
      data: { memberRef: hb.session.memberRef, handle: hb.session.handle },
    });
  }

  return Response.json(
    {
      ok: true,
      order: formatMemberOrder({ ...row, build_json: JSON.stringify(nextBuild), heartbadge_member_ref: hb.session.memberRef }),
    },
    { headers: MEMBER_HEADERS }
  );
}

export function onRequestPost({ request, env }) {
  return handleClaimMemberOrder({ request, env });
}
