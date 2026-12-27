import { reconcileInitialAccess, recordAccessRenewal, applyAmbassadorPaymentReview } from '../../_lib/ambassador-access.mjs';
import { logOrderEvent, upsertCustomerForOrder } from '../../_lib/crm.mjs';
import { extractSessionDetails, verifyStripeSignature } from '../../_lib/stripe.mjs';
import { confirmTrainingEnrollment, releaseTrainingEnrollment, TRAINING_BADGE_NAME } from '../../_lib/training.mjs';

export async function handleStripeWebhook({ request, env, nowSeconds = Math.floor(Date.now() / 1000), fetchImpl = fetch }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503 });
  }
  const secret = typeof env?.STRIPE_WEBHOOK_SECRET === 'string' ? env.STRIPE_WEBHOOK_SECRET.trim() : '';
  if (!secret) {
    return Response.json({ error: 'Webhook signing secret is not configured.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const sigHeader = request.headers.get('stripe-signature');
  const check = await verifyStripeSignature(rawBody, sigHeader, secret, { nowSeconds });
  if (!check.ok) {
    console.warn(JSON.stringify({ event: 'webhook_signature_rejected', reason: check.reason }));
    return Response.json({ error: 'Invalid webhook signature.' }, { status: 400 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  if (!event?.id || !event?.type) {
    return Response.json({ error: 'Malformed Stripe event.' }, { status: 400 });
  }

  const existing = await env.DB.prepare(`SELECT id FROM webhook_events WHERE id = ? LIMIT 1`)
    .bind(event.id)
    .first();
  if (existing) {
    return Response.json({ received: true, duplicate: true });
  }

  const stripeMode = event.livemode ? 'live' : 'test';
  const obj = event.data?.object || {};
  const hintedOrderId = obj?.metadata?.order_id || obj?.client_reference_id || '';
  let orderId = null;

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const details = extractSessionDetails(obj);
    const isPaid = event.type === 'checkout.session.async_payment_succeeded' || details.paymentStatus === 'paid';
    const nextStatus = isPaid ? 'paid' : 'pending';
    const row = await env.DB.prepare(
      `SELECT id, status, promo_codes_json, build_json, shipping_cents FROM orders WHERE stripe_session_id = ? OR id = ? LIMIT 1`
    )
      .bind(obj.id || '', hintedOrderId)
      .first();
    if (row) {
      orderId = row.id;
      const wasPaid = row.status === 'paid';
      const resolvedShippingCents = details.shippingCents > 0
        ? details.shippingCents
        : details.sessionMode === 'subscription'
          ? (row.shipping_cents || 0)
          : 0;
      await env.DB.prepare(
        `UPDATE orders
         SET status = CASE WHEN status = 'refunded' THEN 'refunded' ELSE ? END,
             stripe_session_id = COALESCE(stripe_session_id, ?),
             stripe_payment_intent_id = COALESCE(?, stripe_payment_intent_id),
             customer_email = COALESCE(?, customer_email),
             customer_name = COALESCE(?, customer_name),
             customer_phone = COALESCE(customer_phone, ?),
             shipping_name = COALESCE(shipping_name, ?),
             shipping_address_json = COALESCE(shipping_address_json, ?),
             shipping_country = COALESCE(shipping_country, ?),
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
          obj.id || null,
          details.paymentIntentId,
          details.customerEmail,
          details.customerName,
          details.customerPhone,
          details.shippingName,
          details.shippingAddressJson,
          details.shippingCountry,
          details.discountCents,
          details.discountCents,
          resolvedShippingCents,
          details.taxCents,
          details.totalCents,
          nextStatus,
          orderId
        )
        .run();
      if(isPaid && stripeMode==='live' && details.sessionMode==='subscription'){
        try{await reconcileInitialAccess({env,orderId,session:obj,fetchImpl});}
        catch(err){console.warn('ambassador_initial_invoice_verification_pending',err.message);}
      }
      if (isPaid && !wasPaid && row.promo_codes_json) {
        let applied = [];
        try { applied = JSON.parse(row.promo_codes_json || '[]'); } catch {}
        for (const p of applied) {
          if (p?.code) {
            await env.DB.prepare(
              `UPDATE promo_codes SET times_redeemed = times_redeemed + 1, updated_at = datetime('now') WHERE code = ?`
            )
              .bind(p.code)
              .run()
              .catch(() => {});
          }
        }
      }
      if (details.customerEmail) {
        await upsertCustomerForOrder(env.DB, {
          orderId,
          email: details.customerEmail,
          name: details.customerName || details.shippingName,
          phone: details.customerPhone,
          shippingCountry: details.shippingCountry,
        });
      }
      // Confirm the held Steadwell Academy training seat once payment settles.
      if (isPaid && !wasPaid) {
        const enrolled = await confirmTrainingEnrollment(env.DB, orderId);
        if (enrolled) {
          await logOrderEvent(env.DB, {
            orderId,
            actor: 'training',
            eventType: 'training_enrolled',
            summary: `Steadwell Academy ${enrolled.packageName} training seat confirmed — complete the program to earn the ${TRAINING_BADGE_NAME}.`,
            data: { enrollmentId: enrolled.id, packageId: enrolled.packageId, priceCents: enrolled.priceCents },
          });
        }
      }
      await logOrderEvent(env.DB, {
        orderId,
        actor: 'stripe_webhook',
        eventType: event.type,
        summary: isPaid ? 'Payment confirmed via Stripe webhook.' : 'Checkout session completed (payment pending).',
        data: { stripeEventId: event.id, paymentIntentId: details.paymentIntentId, totalCents: details.totalCents, taxCents: details.taxCents },
      });
      if (isPaid && !wasPaid && row.build_json) {
        let parsedBuild = null;
        try { parsedBuild = JSON.parse(row.build_json); } catch {}
        if (parsedBuild?.opticalAgentOrder) {
          await logOrderEvent(env.DB, {
            orderId,
            actor: 'optical_agent',
            eventType: 'optical_lens_queued',
            summary: `Queued Brilliant Labs Cut Lens Halo order (${parsedBuild.opticalAgentOrder.usageLabel} · ${parsedBuild.opticalAgentOrder.lensPackage?.name}) for single-package fulfillment.`,
            data: parsedBuild.opticalAgentOrder,
          });
        }
        if (parsedBuild?.accessSubscription) {
          await logOrderEvent(env.DB, {
            orderId,
            actor: 'cloud_provisioning',
            eventType: 'access_subscription_activated',
            summary: `Steadwell Access Private Cloud (${parsedBuild.accessSubscription.shortLabel}) activated.`,
            data: { ...parsedBuild.accessSubscription, subscriptionId: details.subscriptionId || null },
          });
        }
      }
    }
  } else if (event.type === 'checkout.session.async_payment_failed') {
    const row = await env.DB.prepare(
      `SELECT id FROM orders WHERE stripe_session_id = ? OR id = ? LIMIT 1`
    )
      .bind(obj.id || '', hintedOrderId)
      .first();
    if (row) {
      orderId = row.id;
      await env.DB.prepare(
        `UPDATE orders SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'payment_failed' END, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(orderId)
        .run();
      const released = await releaseTrainingEnrollment(env.DB, orderId);
      if (released) {
        await logOrderEvent(env.DB, {
          orderId,
          actor: 'training',
          eventType: 'training_seat_released',
          summary: `${released.packageName} training seat released after failed payment.`,
          data: { enrollmentId: released.id, packageId: released.packageId },
        });
      }
    }
  } else if (event.type === 'checkout.session.expired') {
    const row = await env.DB.prepare(
      `SELECT id FROM orders WHERE stripe_session_id = ? OR id = ? LIMIT 1`
    )
      .bind(obj.id || '', hintedOrderId)
      .first();
    if (row) {
      orderId = row.id;
      await env.DB.prepare(
        `UPDATE orders SET status = CASE WHEN status = 'pending' THEN 'expired' ELSE status END, updated_at = datetime('now') WHERE id = ?`
      )
        .bind(orderId)
        .run();
      const released = await releaseTrainingEnrollment(env.DB, orderId);
      if (released) {
        await logOrderEvent(env.DB, {
          orderId,
          actor: 'training',
          eventType: 'training_seat_released',
          summary: `${released.packageName} training seat returned to inventory after the checkout session expired.`,
          data: { enrollmentId: released.id, packageId: released.packageId },
        });
      }
    }
  } else if (event.type === 'invoice.payment_succeeded' && stripeMode==='live') {
    try{orderId=await recordAccessRenewal({env,invoice:obj,fetchImpl});}
    catch(err){
      // Stripe retries verification failures instead of silently losing a renewal.
      console.error('ambassador_renewal_verification_pending',err.message);
      return Response.json({error:'Renewal verification pending.'},{status:503});
    }
  } else if (event.type === 'charge.dispute.created' && stripeMode==='live') {
    const paymentIntentId=typeof obj.payment_intent==='string'?obj.payment_intent:obj.payment_intent?.id||null;
    try{orderId=await applyAmbassadorPaymentReview(env.DB,{paymentIntentId,disputed:true});}
    catch(err){console.error('ambassador_dispute_review_pending',err.message);return Response.json({error:'Dispute review pending.'},{status:503});}
  } else if (event.type === 'charge.refunded') {
    const paymentIntentId = typeof obj.payment_intent === 'string'
      ? obj.payment_intent
      : obj.payment_intent?.id || null;
    if (paymentIntentId) {
      if(stripeMode==='live'){
        try{
          const parentOrder=await applyAmbassadorPaymentReview(env.DB,{
            paymentIntentId,amountRefunded:Number.isInteger(obj.amount_refunded)?obj.amount_refunded:0,
          });
          if(parentOrder)orderId=parentOrder;
        }catch(err){
          // Old development databases before the migration have no renewal table.
          if(!/no such table|unhandled|unsupported|not implemented/i.test(String(err.message))){
            console.error('ambassador_refund_review_pending',err.message);
            return Response.json({error:'Renewal refund review pending.'},{status:503});
          }
        }
      }
      const row = await env.DB.prepare(
        `SELECT id FROM orders WHERE stripe_payment_intent_id = ? LIMIT 1`
      )
        .bind(paymentIntentId)
        .first();
      if (row) {
        orderId = row.id;
        const amountRefunded = Number.isInteger(obj.amount_refunded) ? obj.amount_refunded : 0;
        const fullyRefunded = Boolean(obj.refunded) || (amountRefunded >= Number(obj.amount) && Number(obj.amount) > 0);
        await env.DB.prepare(
          `UPDATE orders
           SET status = CASE WHEN ? THEN 'refunded' ELSE status END,
               stripe_charge_id = COALESCE(?, stripe_charge_id),
               amount_refunded_cents = MAX(COALESCE(amount_refunded_cents, 0), ?),
               updated_at = datetime('now')
           WHERE id = ?`
        )
          .bind(fullyRefunded ? 1 : 0, obj.id || null, amountRefunded, orderId)
          .run();
        await logOrderEvent(env.DB, {
          orderId,
          actor: 'stripe_webhook',
          eventType: 'charge.refunded',
          summary: fullyRefunded ? 'Order fully refunded in Stripe.' : `Partial refund recorded (${amountRefunded} cents).`,
          data: { chargeId: obj.id || null, amountRefunded },
        });
        if (fullyRefunded) {
          // Completed trainings keep their seat and Heart Badge; unpaid/enrolled seats return to inventory.
          const released = await releaseTrainingEnrollment(env.DB, orderId, { status: 'refunded' });
          if (released) {
            await logOrderEvent(env.DB, {
              orderId,
              actor: 'training',
              eventType: 'training_seat_released',
              summary: `${released.packageName} training seat returned to inventory after a full refund.`,
              data: { enrollmentId: released.id, packageId: released.packageId, reason: 'refund' },
            });
          }
        }
      }
    }
  }

  await env.DB.prepare(
    `INSERT OR IGNORE INTO webhook_events (id, event_type, stripe_mode, order_id, payload_json)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(event.id, event.type, stripeMode, orderId, JSON.stringify({ id: event.id, type: event.type, objectId: obj.id || null, livemode: Boolean(event.livemode) }))
    .run();

  console.log(JSON.stringify({
    event: 'webhook_processed',
    stripeEventId: event.id,
    stripeEventType: event.type,
    stripeMode,
    orderId,
  }));

  return Response.json({ received: true });
}

export function onRequestPost(context) {
  return handleStripeWebhook(context);
}
