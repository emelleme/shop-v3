import { adminHeaders, getAdminActor, requireAdmin } from '../../../../../../_lib/admin.mjs';
import { logOrderEvent } from '../../../../../../_lib/crm.mjs';
import { sendSteadwellEmail } from '../../../../../../_lib/email-templates.mjs';
import {
  TOPIC_LABELS,
  formatShippingAddressLines,
  listOrderMessages,
  summarizeOpenLoopState,
} from '../../../../../../_lib/trellis-thread.mjs';

function parseJsonSafe(raw, fallback = null) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export async function handleSendQueuedOrderMessage({ request, env, orderId, messageId, fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const oid = String(orderId || '').trim();
  const mid = String(messageId || '').trim();
  const row = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(oid, oid)
    .first();
  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404, headers: adminHeaders() });
  }
  if (!row.customer_email) {
    return Response.json({ error: 'Order has no customer email address.' }, { status: 400, headers: adminHeaders() });
  }

  const msg = await env.DB.prepare(`SELECT * FROM order_messages WHERE id = ? AND order_id = ? LIMIT 1`)
    .bind(mid, row.id)
    .first();
  if (!msg) {
    return Response.json({ error: 'Queued message not found.' }, { status: 404, headers: adminHeaders() });
  }
  if (msg.visibility !== 'shared' || msg.sender_role !== 'admin') {
    return Response.json({ error: 'Only shared outbound Steadwell messages can be emailed.' }, { status: 400, headers: adminHeaders() });
  }
  if (msg.email_sent) {
    return Response.json({ error: 'This email has already been sent.' }, { status: 409, headers: adminHeaders() });
  }

  const addr = parseJsonSafe(row.shipping_address_json, null);
  const emailResult = await sendSteadwellEmail({
    env,
    to: row.customer_email,
    templateId: 'order_message',
    data: {
      orderNumber: row.order_number,
      customerName: row.customer_name || row.shipping_name || '',
      topicLabel: TOPIC_LABELS[msg.topic] || 'Order update',
      subjectLine: msg.subject || '',
      messageBody: msg.body || '',
      loopLabel: msg.loop_status === 'open_they_owe' ? 'Awaiting your reply' : msg.loop_status === 'resolved' ? 'Resolved' : '',
      shippingAddress: addr ? formatShippingAddressLines(addr, row.shipping_name || row.customer_name) : '',
      trackingCarrier: row.tracking_carrier || '',
      trackingNumber: row.tracking_number || '',
      trackingUrl: row.tracking_url || '',
      portalUrl: `${env?.SITE_URL || 'https://shop.steadwell.solutions'}/#orders`,
    },
    fetchImpl,
  });

  if (emailResult.sent) {
    await env.DB.prepare(
      `UPDATE order_messages SET email_sent = 1, email_provider = ?, email_message_id = ? WHERE id = ?`
    )
      .bind(emailResult.provider || null, emailResult.messageId || null, msg.id)
      .run();
    const actor = await getAdminActor(request, env);
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'admin_email_sent',
      summary: `Sent queued email to ${row.customer_email} via no-reply@steadwell.solutions (${msg.subject || TOPIC_LABELS[msg.topic] || 'Update'})`,
      data: { messageId: msg.id, provider: emailResult.provider || null, emailMessageId: emailResult.messageId || null },
    });
  }

  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: true });
  return Response.json(
    { ok: true, emailResult, messages, openLoop: summarizeOpenLoopState(messages) },
    { headers: adminHeaders() }
  );
}

export function onRequestPost({ request, env, params }) {
  return handleSendQueuedOrderMessage({ request, env, orderId: params?.id, messageId: params?.msgId });
}
