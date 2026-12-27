import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';
import { inspectShippingAddress, listOrderMessages, summarizeOpenLoopState } from '../../_lib/trellis-thread.mjs';
import { sightLensQuote } from '../../../dist/sight-lenses.mjs';
import { TRAINING_BADGE_NAME } from '../../../dist/model.mjs';
import { getTrainingEnrollmentForOrder } from '../../_lib/training.mjs';

const MEMBER_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

export function parseBuildSafe(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function orderBelongsToMember(row, memberRef) {
  if (!row || !memberRef) return false;
  if (row.heartbadge_member_ref && row.heartbadge_member_ref === memberRef) return true;
  const build = parseBuildSafe(row.build_json);
  return Boolean(build?.heartbadge?.memberRef && build.heartbadge.memberRef === memberRef);
}

export function formatMemberOrder(row, events = [], messages = [], trainingEnrollment = null) {
  let items = [];
  let laterItems = [];
  let shippingAddress = null;
  const build = parseBuildSafe(row.build_json);
  try { items = JSON.parse(row.items_json || '[]'); } catch {}
  try { laterItems = JSON.parse(row.later_items_json || '[]'); } catch {}
  try { shippingAddress = row.shipping_address_json ? JSON.parse(row.shipping_address_json) : null; } catch {}

  const lensQ = build?.sightLens ? sightLensQuote(build.sightLens) : null;
  const sightLensSummary = lensQ?.configured
    ? {
        summary: lensQ.shortSummary,
        rxBadge: lensQ.rxBadge,
        rxMode: lensQ.lens.rxMode,
        needsRx: lensQ.lens.rxMode === 'send_later',
        rxFileName: lensQ.lens.rxFile?.name || null,
        totalCents: lensQ.totalCents,
        singlePackage: true,
      }
    : null;

  const accessSummary = build?.accessSubscription
    ? {
        planId: build.accessSubscription.planId,
        interval: build.accessSubscription.interval,
        priceCents: build.accessSubscription.priceCents,
        shortLabel: build.accessSubscription.shortLabel,
        label: build.accessSubscription.label,
      }
    : null;

  const fulfillmentStatus = row.fulfillment_status || 'unfulfilled';
  const editable = !['shipped', 'delivered', 'canceled'].includes(fulfillmentStatus);
  const hasShippable = items.some((i) => i.shippable !== false);
  const shippingCheck = inspectShippingAddress(shippingAddress, row.shipping_name || row.customer_name, row.customer_phone);
  const customerUpdates = Array.isArray(build?.customerUpdates) ? build.customerUpdates : [];
  const sharedMessages = (messages || []).filter((m) => m.visibility !== 'internal');
  const openLoop = summarizeOpenLoopState(sharedMessages);
  const threadHeadHash = sharedMessages.length ? sharedMessages[sharedMessages.length - 1].contentHash : null;
  const roboticsSummary = build?.kind === 'robotics' && build?.robot
    ? {
        modelId: build.robot.id,
        qty: build.robot.qty || 1,
        paint: build.robot.paint || null,
        trim: build.robot.trim || null,
        head: build.robot.head || null,
        hands: build.robot.hands || null,
        callsign: build.robot.callsign || null,
        paymentPlan: build.paymentPlan || null,
        configuredTotalCents: build.configuredTotalCents || row.total_cents || 0,
        depositTotalCents: build.depositTotalCents || null,
        balanceDueCents: build.balanceDueCents || 0,
      }
    : null;

  const trainingPkg = build?.trainingPackage || null;
  const trainingSummary = trainingPkg
    ? {
        packageId: trainingPkg.id || trainingPkg.packageId || null,
        name: trainingPkg.name || trainingPkg.packageName || null,
        priceCents: trainingPkg.priceCents || 0,
        status: trainingEnrollment?.status || 'held',
        badgeName: TRAINING_BADGE_NAME,
        badge: trainingEnrollment?.credentialId
          ? {
              name: TRAINING_BADGE_NAME,
              credentialId: trainingEnrollment.credentialId,
              badgeHash: trainingEnrollment.badgeHash,
              issuedAt: trainingEnrollment.badgeIssuedAt || trainingEnrollment.completedAt || null,
            }
          : null,
      }
    : null;

  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    fulfillmentStatus,
    editable,
    stripeMode: row.stripe_mode,
    items,
    laterItems,
    currency: row.currency || 'usd',
    subtotalCents: row.subtotal_cents || 0,
    discountCents: row.discount_cents || 0,
    promoCode: row.promo_code || null,
    shippingCents: row.shipping_cents || 0,
    taxCents: row.tax_cents || 0,
    totalCents: row.total_cents || 0,
    shippingName: row.shipping_name || row.customer_name || null,
    shippingPhone: row.customer_phone || null,
    shippingAddress,
    hasShippable,
    addressComplete: shippingCheck.complete,
    missingAddressFields: shippingCheck.missingFields,
    trackingCarrier: row.tracking_carrier || null,
    trackingNumber: row.tracking_number || null,
    trackingUrl: row.tracking_url || null,
    shippedAt: row.shipped_at || null,
    deliveredAt: row.delivered_at || null,
    purpose: row.purpose || '',
    purposeNote: row.purpose_note || '',
    sightLensSummary,
    accessSummary,
    roboticsSummary,
    trainingSummary,
    customerUpdates,
    messages: sharedMessages,
    openLoop,
    threadHeadHash,
    cancelRequested: Boolean(build?.cancelRequested),
    events: events
      .filter((e) => !String(e.actor || '').startsWith('hb:') && e.actor !== 'admin' || ['fulfillment_updated', 'admin_email_sent', 'admin_message_posted'].includes(e.event_type))
      .map((e) => ({
        eventType: e.event_type,
        summary: e.summary,
        createdAt: e.created_at,
      })),
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
  };
}

export async function handleListMemberOrders({ request, env, fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503, headers: MEMBER_HEADERS });
  }
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef) {
    return Response.json({ error: 'Connect your HeartBadge to view and manage your orders.' }, { status: 401, headers: MEMBER_HEADERS });
  }

  const mintedDisplayId = /^HB-[FL]-\d{9}-/i.test(String(hb.session.displayId || '').trim())
    ? String(hb.session.displayId).trim()
    : null;

  let rows = [];
  try {
    if (mintedDisplayId) {
      // Safe one-time auto-link for pre-attributed orders whose minted HeartBadge ID
      // matches this verified session and has not been bound to any memberRef yet.
      await env.DB.prepare(
        `UPDATE orders
         SET heartbadge_member_ref = ?, updated_at = datetime('now')
         WHERE heartbadge_member_ref IS NULL AND UPPER(heartbadge_handle) = UPPER(?)`
      )
        .bind(hb.session.memberRef, mintedDisplayId)
        .run()
        .catch(() => {});
    }
    const res = await env.DB.prepare(
      `SELECT * FROM orders
       WHERE heartbadge_member_ref = ? OR build_json LIKE ?
       ORDER BY created_at DESC LIMIT 100`
    )
      .bind(hb.session.memberRef, `%${hb.session.memberRef}%`)
      .all();
    rows = (res.results || []).filter((r) => orderBelongsToMember(r, hb.session.memberRef));
  } catch {
    // Graceful fallback before 0007_heartbadge_auth.sql migration adds heartbadge_member_ref column
    const res = await env.DB.prepare(
      `SELECT * FROM orders WHERE build_json LIKE ? ORDER BY created_at DESC LIMIT 100`
    )
      .bind(`%${hb.session.memberRef}%`)
      .all();
    rows = (res.results || []).filter((r) => orderBelongsToMember(r, hb.session.memberRef));
  }

  const orders = [];
  for (const row of rows) {
    let events = [];
    try {
      const evRes = await env.DB.prepare(
        `SELECT actor, event_type, summary, created_at FROM order_events WHERE order_id = ? ORDER BY created_at DESC LIMIT 12`
      )
        .bind(row.id)
        .all();
      events = evRes.results || [];
    } catch {}
    const messages = await listOrderMessages(env.DB, row.id, { includeInternal: false });
    const trainingEnrollment = await getTrainingEnrollmentForOrder(env.DB, row.id);
    orders.push(formatMemberOrder(row, events, messages, trainingEnrollment));
  }

  return Response.json(
    {
      ok: true,
      member: hb.session,
      orders,
    },
    { headers: MEMBER_HEADERS }
  );
}

export function onRequestGet({ request, env }) {
  return handleListMemberOrders({ request, env });
}
