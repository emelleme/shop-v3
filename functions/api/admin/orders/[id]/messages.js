import { adminHeaders, getAdminActor, requireAdmin } from '../../../../_lib/admin.mjs';
import { logOrderEvent } from '../../../../_lib/crm.mjs';
import { sendSteadwellEmail } from '../../../../_lib/email-templates.mjs';
import {
  LOOP_LABELS,
  TOPIC_LABELS,
  appendOrderMessage,
  formatShippingAddressLines,
  listOrderMessages,
  sanitizeLoopStatus,
  sanitizeTopic,
  sanitizeVisibility,
  summarizeOpenLoopState,
} from '../../../../_lib/trellis-thread.mjs';

function parseJsonSafe(raw, fallback = null) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export async function handleAdminOrderMessagesGet({ request, env, orderId }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(orderId || '').trim();
  const row = await env.DB.prepare(`SELECT id, order_number FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(id, id)
    .first();
  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404, headers: adminHeaders() });
  }
  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: true });
  return Response.json(
    { ok: true, orderId: row.id, orderNumber: row.order_number, messages, openLoop: summarizeOpenLoopState(messages) },
    { headers: adminHeaders() }
  );
}

export async function handleAdminOrderMessagesPost({ request, env, orderId, fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(orderId || '').trim();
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

  const text = String(body?.body || '').trim();
  if (!text) {
    return Response.json({ error: 'Message body is required.' }, { status: 400, headers: adminHeaders() });
  }

  const visibility = sanitizeVisibility(body?.visibility, 'shared');
  const topic = sanitizeTopic(body?.topic, 'general');
  const loopStatus = visibility === 'internal' ? 'none' : sanitizeLoopStatus(body?.loopStatus, 'open_they_owe');
  const subject = String(body?.subject || '').trim().slice(0, 140);
  const sendEmail = visibility === 'shared' && Boolean(body?.sendEmail) && Boolean(row.customer_email);
  const includeShipping = Boolean(body?.includeShipping);
  const actor = await getAdminActor(request, env);
  const build = parseJsonSafe(row.build_json, {});
  const memberRef = row.heartbadge_member_ref || build?.heartbadge?.memberRef || null;

  let emailResult = null;
  if (sendEmail) {
    const addr = parseJsonSafe(row.shipping_address_json, null);
    try {
      emailResult = await sendSteadwellEmail({
        env,
        to: row.customer_email,
        templateId: 'order_message',
        data: {
          orderNumber: row.order_number,
          customerName: row.customer_name || row.shipping_name || '',
          topicLabel: TOPIC_LABELS[topic] || 'Order update',
          subjectLine: subject,
          messageBody: text,
          loopLabel: loopStatus === 'open_they_owe' ? 'Awaiting your reply' : loopStatus === 'resolved' ? 'Resolved' : '',
          shippingAddress: includeShipping && addr ? formatShippingAddressLines(addr, row.shipping_name || row.customer_name) : '',
          trackingCarrier: includeShipping ? (row.tracking_carrier || '') : '',
          trackingNumber: includeShipping ? (row.tracking_number || '') : '',
          trackingUrl: includeShipping ? (row.tracking_url || '') : '',
          portalUrl: `${env?.SITE_URL || 'https://shop.steadwell.solutions'}/#orders`,
        },
        fetchImpl,
      });
    } catch (err) {
      emailResult = { sent: false, provider: 'error', reason: err.message || 'Email delivery failed.' };
    }
  }

  const message = await appendOrderMessage(env.DB, {
    orderId: row.id,
    memberRef,
    topic,
    senderRole: 'admin',
    senderLabel: visibility === 'internal' ? actor : 'Steadwell Support',
    visibility,
    subject,
    body: text,
    loopStatus,
    emailSent: Boolean(emailResult?.sent),
    emailProvider: emailResult?.provider || null,
    emailMessageId: emailResult?.messageId || null,
  });

  await logOrderEvent(env.DB, {
    orderId: row.id,
    actor,
    eventType: visibility === 'internal' ? 'internal_note_added' : emailResult?.sent ? 'admin_email_sent' : 'admin_message_posted',
    summary: visibility === 'internal'
      ? `Internal [${TOPIC_LABELS[topic]}] note logged`
      : `${emailResult?.sent ? 'Emailed via no-reply@steadwell.solutions' : 'Posted shared message'} [${TOPIC_LABELS[topic]}] · ${LOOP_LABELS[loopStatus] || loopStatus}${subject ? `: ${subject}` : ''}`,
    data: {
      messageId: message.id,
      topic,
      visibility,
      loopStatus,
      contentHash: message.contentHash,
      emailSent: Boolean(emailResult?.sent),
      provider: emailResult?.provider || null,
    },
  });

  const messages = await listOrderMessages(env.DB, row.id, { includeInternal: true });
  return Response.json(
    { ok: true, message, messages, openLoop: summarizeOpenLoopState(messages), emailResult },
    { status: 201, headers: adminHeaders() }
  );
}

export function onRequestGet({ request, env, params }) {
  return handleAdminOrderMessagesGet({ request, env, orderId: params?.id });
}

export function onRequestPost({ request, env, params }) {
  return handleAdminOrderMessagesPost({ request, env, orderId: params?.id });
}
