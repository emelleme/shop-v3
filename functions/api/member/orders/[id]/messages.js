import { logOrderEvent } from '../../../../_lib/crm.mjs';
import { readHeartBadgeSession } from '../../../../_lib/heartbadge.mjs';
import {
  TOPIC_LABELS,
  appendOrderMessage,
  listOrderMessages,
  sanitizeTopic,
  summarizeOpenLoopState,
} from '../../../../_lib/trellis-thread.mjs';
import { orderBelongsToMember } from '../../orders.js';

const MEMBER_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function handleMemberOrderMessagesGet({ request, env, orderId, fetchImpl = fetch }) {
  if (!env?.DB) return Response.json({ error: 'Order database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'Connect your HeartBadge first.' }, { status: 401, headers: MEMBER_HEADERS });
  }
  const id = String(orderId || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`).bind(id, id).first();
  if (!row || !orderBelongsToMember(row, hb.session.memberRef)) {
    return Response.json({ error: 'Order not found on your HeartBadge account.' }, { status: 404, headers: MEMBER_HEADERS });
  }
  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: false });
  return Response.json(
    { ok: true, orderId: row.id, orderNumber: row.order_number, messages, openLoop: summarizeOpenLoopState(messages) },
    { headers: MEMBER_HEADERS }
  );
}

export async function handleMemberOrderMessagesPost({ request, env, orderId, fetchImpl = fetch }) {
  if (!env?.DB) return Response.json({ error: 'Order database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'Connect your HeartBadge first.' }, { status: 401, headers: MEMBER_HEADERS });
  }
  const id = String(orderId || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`).bind(id, id).first();
  if (!row || !orderBelongsToMember(row, hb.session.memberRef)) {
    return Response.json({ error: 'Order not found on your HeartBadge account.' }, { status: 404, headers: MEMBER_HEADERS });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: MEMBER_HEADERS });
  }
  const text = String(body?.body || '').trim();
  if (!text) {
    return Response.json({ error: 'Please enter a message.' }, { status: 400, headers: MEMBER_HEADERS });
  }
  const topic = sanitizeTopic(body?.topic, 'general');
  const subject = String(body?.subject || '').trim().slice(0, 120);
  const memberLabel = hb.session.displayId || hb.session.handle || 'HeartBadge Member';

  const message = await appendOrderMessage(env.DB, {
    orderId: row.id,
    memberRef: hb.session.memberRef,
    topic,
    senderRole: 'member',
    senderLabel: memberLabel,
    visibility: 'shared',
    subject,
    body: text,
    loopStatus: 'open_you_owe',
  });

  await logOrderEvent(env.DB, {
    orderId: row.id,
    actor: `member:${memberLabel}`,
    eventType: 'member_message_posted',
    summary: `Member message [${TOPIC_LABELS[topic] || topic}]: ${text.slice(0, 140)}`,
    data: { messageId: message.id, topic, contentHash: message.contentHash },
  });

  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: false });
  return Response.json(
    { ok: true, message, messages, openLoop: summarizeOpenLoopState(messages) },
    { status: 201, headers: MEMBER_HEADERS }
  );
}

export function onRequestGet({ request, env, params }) {
  return handleMemberOrderMessagesGet({ request, env, orderId: params?.id });
}

export function onRequestPost({ request, env, params }) {
  return handleMemberOrderMessagesPost({ request, env, orderId: params?.id });
}
