import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';
import { buildCoraMemberShopContext, listOrderMessages } from '../../_lib/trellis-thread.mjs';
import { formatMemberOrder, orderBelongsToMember } from './orders.js';

const MEMBER_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

// Privacy-scoped private context endpoint for future CoRA integration.
// Returns ONLY the authenticated HeartBadge member's own order matters,
// shared thread messages, and open loops — never internal admin notes,
// Stripe IDs, raw Rx file bytes, or other members' records.
export async function handleGetCoraMemberContext({ request, env, fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  }
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'HeartBadge session required for CoRA private context.' }, { status: 401, headers: MEMBER_HEADERS });
  }
  const url = new URL(request.url);
  const includeMessages = url.searchParams.get('includeMessages') !== '0';

  let rows = [];
  try {
    const res = await env.DB.prepare(
      `SELECT * FROM orders
       WHERE heartbadge_member_ref = ? OR build_json LIKE ?
       ORDER BY created_at DESC LIMIT 100`
    )
      .bind(hb.session.memberRef, `%${hb.session.memberRef}%`)
      .all();
    rows = (res.results || []).filter((r) => orderBelongsToMember(r, hb.session.memberRef));
  } catch {
    const res = await env.DB.prepare(
      `SELECT * FROM orders WHERE build_json LIKE ? ORDER BY created_at DESC LIMIT 100`
    )
      .bind(`%${hb.session.memberRef}%`)
      .all();
    rows = (res.results || []).filter((r) => orderBelongsToMember(r, hb.session.memberRef));
  }

  const formattedOrders = [];
  for (const row of rows) {
    const messages = await listOrderMessages(env.DB, row.id, { includeInternal: false });
    formattedOrders.push(formatMemberOrder(row, [], messages));
  }

  const context = buildCoraMemberShopContext({
    memberSession: hb.session,
    formattedOrders,
    includeMessages,
  });

  return Response.json({ ok: true, context }, { headers: MEMBER_HEADERS });
}

export function onRequestGet({ request, env }) {
  return handleGetCoraMemberContext({ request, env });
}
