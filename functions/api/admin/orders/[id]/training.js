import { adminHeaders, getAdminActor, requireAdmin } from '../../../../_lib/admin.mjs';
import { logOrderEvent } from '../../../../_lib/crm.mjs';
import { completeTrainingEnrollment, TRAINING_BADGE_NAME } from '../../../../_lib/training.mjs';

// Admin records Steadwell Academy training completion for an order and issues
// the Steadwell Heart Badge credential (SW-HB-… + SHA-256 receipt).
export async function handleOrderTrainingComplete({ request, env, orderId }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(orderId || '').trim();
  const row = await env.DB.prepare(`SELECT id, order_number FROM orders WHERE id = ? OR order_number = ? LIMIT 1`)
    .bind(id, id)
    .first();
  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404, headers: adminHeaders() });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {}
  if (body?.action && body.action !== 'complete') {
    return Response.json({ error: 'Unsupported training action.' }, { status: 400, headers: adminHeaders() });
  }

  const actor = await getAdminActor(request, env);
  const result = await completeTrainingEnrollment(env.DB, { orderId: row.id, actor });
  if (!result.ok) {
    if (result.reason === 'not_found') {
      return Response.json({ error: 'This order has no Steadwell Academy training enrollment.' }, { status: 404, headers: adminHeaders() });
    }
    if (result.reason === 'not_enrolled') {
      return Response.json(
        { error: 'The training seat must be paid and enrolled before completion can be recorded.' },
        { status: 409, headers: adminHeaders() }
      );
    }
    return Response.json({ error: 'Training completion could not be recorded. Refresh and try again.' }, { status: 409, headers: adminHeaders() });
  }

  if (!result.alreadyCompleted) {
    await logOrderEvent(env.DB, {
      orderId: row.id,
      actor,
      eventType: 'training_completed',
      summary: `Steadwell Academy ${result.enrollment.packageName} training marked complete — ${TRAINING_BADGE_NAME} issued (${result.badge.credentialId}).`,
      data: {
        enrollmentId: result.enrollment.id,
        packageId: result.enrollment.packageId,
        ...result.badge,
      },
    });
  }

  return Response.json(
    {
      ok: true,
      alreadyCompleted: Boolean(result.alreadyCompleted),
      training: result.enrollment,
      badge: result.badge,
    },
    { headers: adminHeaders() }
  );
}

export function onRequestPost({ request, env, params }) {
  return handleOrderTrainingComplete({ request, env, orderId: params?.id });
}
