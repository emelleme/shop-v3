import { logOrderEvent, upsertCustomerForOrder } from '../_lib/crm.mjs';
import { extractSessionDetails, stripeModeFromKey, stripeRequest } from '../_lib/stripe.mjs';
import { sightLensQuote } from '../../dist/sight-lenses.mjs';
import { TRAINING_BADGE_NAME } from '../../dist/model.mjs';
import { confirmTrainingEnrollment, getTrainingEnrollmentForOrder } from '../_lib/training.mjs';

function formatOrder(row, trainingEnrollment = null) {
  let items = [];
  let laterItems = [];
  let promoCodes = [];
  let build = null;
  try { items = JSON.parse(row.items_json || '[]'); } catch {}
  try { laterItems = JSON.parse(row.later_items_json || '[]'); } catch {}
  try { promoCodes = JSON.parse(row.promo_codes_json || '[]'); } catch {}
  try { build = row.build_json ? JSON.parse(row.build_json) : null; } catch {}
  const lensQ = build?.sightLens ? sightLensQuote(build.sightLens) : null;
  const sightLensSummary = lensQ?.configured
    ? { summary: lensQ.shortSummary, rxBadge: lensQ.rxBadge, totalCents: lensQ.totalCents, singlePackage: true }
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
  const trainingPkg = build?.trainingPackage || null;
  const trainingSummary = trainingPkg
    ? {
        packageId: trainingPkg.id || trainingPkg.packageId || null,
        name: trainingPkg.name || trainingPkg.packageName || null,
        priceCents: trainingPkg.priceCents || 0,
        status: trainingEnrollment?.status || 'held',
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
    orderNumber: row.order_number,
    status: row.status,
    stripeMode: row.stripe_mode,
    items,
    laterItems,
    sightLensSummary,
    accessSummary,
    trainingSummary,
    promoCode: row.promo_code || null,
    promoCodes,
    currency: row.currency,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents || 0,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    freeShippingApplied: Boolean(row.free_shipping_applied),
    shippingCountry: row.shipping_country || null,
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
  };
}

export async function handleGetOrder({ request, env, fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const sessionId = (url.searchParams.get('session_id') || '').trim();
  if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId)) {
    return Response.json({ error: 'Invalid session_id.' }, { status: 400 });
  }

  let row = await env.DB.prepare(
    `SELECT id, order_number, status, stripe_mode, build_json, items_json, later_items_json, promo_code, promo_codes_json, currency,
            subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, free_shipping_applied,
            shipping_country, paid_at, created_at
     FROM orders WHERE stripe_session_id = ? LIMIT 1`
  )
    .bind(sessionId)
    .first();

  if (!row) {
    return Response.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Reconcile pending orders directly with Stripe in case the return redirect beats the webhook.
  const secretKey = typeof env?.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY.trim() : '';
  const keyMode = stripeModeFromKey(secretKey);
  if (row.status === 'pending' && keyMode && keyMode === row.stripe_mode) {
    try {
      const session = await stripeRequest(secretKey, `/checkout/sessions/${encodeURIComponent(sessionId)}`, {
        fetchImpl,
      });
      const details = extractSessionDetails(session);
      const nextStatus = details.paymentStatus === 'paid'
        ? 'paid'
        : details.sessionStatus === 'expired'
          ? 'expired'
          : 'pending';
      if (nextStatus !== row.status || details.taxCents !== row.tax_cents || details.totalCents !== row.total_cents) {
        await env.DB.prepare(
          `UPDATE orders
           SET status = ?,
               stripe_payment_intent_id = COALESCE(?, stripe_payment_intent_id),
               customer_email = COALESCE(?, customer_email),
               customer_name = COALESCE(?, customer_name),
               customer_phone = COALESCE(?, customer_phone),
               shipping_name = COALESCE(?, shipping_name),
               shipping_address_json = COALESCE(?, shipping_address_json),
               shipping_country = COALESCE(?, shipping_country),
               discount_cents = CASE WHEN ? > 0 THEN ? ELSE discount_cents END,
               shipping_cents = ?,
               tax_cents = ?,
               total_cents = COALESCE(?, total_cents),
               paid_at = CASE WHEN ? = 'paid' THEN COALESCE(paid_at, datetime('now')) ELSE paid_at END,
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(
            nextStatus,
            details.paymentIntentId,
            details.customerEmail,
            details.customerName,
            details.customerPhone,
            details.shippingName,
            details.shippingAddressJson,
            details.shippingCountry,
            details.discountCents,
            details.discountCents,
            details.shippingCents > 0 ? details.shippingCents : (details.sessionMode === 'subscription' ? (row.shipping_cents || 0) : 0),
            details.taxCents,
            details.totalCents,
            nextStatus,
            row.id
          )
          .run();
        if (details.customerEmail) {
          await upsertCustomerForOrder(env.DB, {
            orderId: row.id,
            email: details.customerEmail,
            name: details.customerName || details.shippingName,
            phone: details.customerPhone,
            shippingCountry: details.shippingCountry,
          });
        }
        if (nextStatus === 'paid' && row.status !== 'paid') {
          await logOrderEvent(env.DB, {
            orderId: row.id,
            actor: 'stripe_reconcile',
            eventType: 'payment_confirmed',
            summary: 'Payment confirmed on return from Stripe Checkout.',
            data: { taxCents: details.taxCents, shippingCents: details.shippingCents, totalCents: details.totalCents },
          });
        }
        row = {
          ...row,
          status: nextStatus,
          discount_cents: details.discountCents > 0 ? details.discountCents : row.discount_cents,
          shipping_cents: details.shippingCents,
          tax_cents: details.taxCents,
          total_cents: details.totalCents ?? row.total_cents,
          shipping_country: details.shippingCountry || row.shipping_country,
          paid_at: nextStatus === 'paid' ? (row.paid_at || new Date().toISOString()) : row.paid_at,
        };
      }
    } catch (err) {
      console.warn(JSON.stringify({
        event: 'order_reconcile_failed',
        orderNumber: row.order_number,
        message: err.message,
      }));
    }
  }

  // If the return redirect beat the webhook, confirm the held training seat for paid orders.
  if (row.status === 'paid') {
    await confirmTrainingEnrollment(env.DB, row.id).catch(() => null);
  }
  const trainingEnrollment = await getTrainingEnrollmentForOrder(env.DB, row.id);

  return Response.json(
    { order: formatOrder(row, trainingEnrollment) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export function onRequestGet(context) {
  return handleGetOrder(context);
}
