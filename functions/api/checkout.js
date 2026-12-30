import { DEFAULT_TAX_CODE, resolveOrderFromBuild, resolveRoboticsOrderFromBuild } from '../_lib/catalog.mjs';
import { restore } from '../../dist/model.mjs';
import { clean as cleanRobot } from '../../dist/robot-model.mjs';
import { resolveExternalPurismPayload, PURISM_CAMPAIGN_URL } from '../../dist/private-model.mjs';
import { ambassadorPolicy, resolveAmbassadorAttribution, recordAmbassadorAttribution } from '../_lib/ambassadors.mjs';
import { logOrderEvent } from '../_lib/crm.mjs';
import { readHeartBadgeSession } from '../_lib/heartbadge.mjs';
import { resolvePromosForOrder } from '../_lib/promos.mjs';
import { claimTrainingSeat, resolveTrainingSelection } from '../_lib/training.mjs';
import {
  buildCheckoutSessionParams,
  computeShippingQuote,
  parseAllowedCountries,
  resolveAllowedOrigin,
  stripeModeFromKey,
  stripeRequest,
} from '../_lib/stripe.mjs';

function makeOrderNumber() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const code = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const year = new Date().getUTCFullYear();
  return `SW-${year}-${code}`;
}

export async function handleCreateCheckout({ request, env, fetchImpl = fetch, nowMs = Date.now() }) {
  if (!env?.DB) {
    return Response.json({ error: 'Order database is not configured.' }, { status: 503 });
  }
  const secretKey = typeof env?.STRIPE_SECRET_KEY === 'string' ? env.STRIPE_SECRET_KEY.trim() : '';
  const stripeMode = stripeModeFromKey(secretKey);
  if (!stripeMode) {
    return Response.json(
      { error: 'Payments are not active yet. Add STRIPE_SECRET_KEY in Cloudflare Pages to enable checkout.' },
      { status: 503 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const externalPurism = resolveExternalPurismPayload(body);
  if (externalPurism) {
    const isCrowd = externalPurism.id === 'purism-librem-5-v2' || externalPurism.listingType === 'external_crowdfunding' || externalPurism.type === 'external_crowdfunding';
    return Response.json(
      {
        error: isCrowd
          ? 'Purism Librem 5 v2 crowdfunding contributions are processed directly by Purism and cannot be checked out through Steadwell retail checkout.'
          : `${externalPurism.name || 'Purism hardware'} orders are handled directly by Purism on puri.sm and cannot be checked out through Steadwell retail checkout.`,
        code: isCrowd ? 'external_crowdfunding' : 'external_purism_hardware',
        campaignUrl: externalPurism.purismUrl || externalPurism.campaignUrl || PURISM_CAMPAIGN_URL,
      },
      { status: 400 }
    );
  }

  const taxCode = env?.STRIPE_TAX_CODE || DEFAULT_TAX_CODE;

  // Optional Steadwell Academy training add-on: DB-authoritative price + seat availability.
  const requestedTraining = body?.robotBuild
    ? (cleanRobot(body.robotBuild)?.training || null)
    : (restore(body?.build)?.training || null);
  let trainingPackage = null;
  if (requestedTraining) {
    let selection;
    try {
      selection = await resolveTrainingSelection(env.DB, requestedTraining);
    } catch {
      return Response.json(
        { error: 'Steadwell Academy training enrollment is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }
    if (!selection.ok) {
      if (selection.reason === 'sold_out') {
        return Response.json(
          {
            error: `Sorry — ${selection.package?.name || 'that'} training seats just sold out. Seats are first come, first served — remove the training add-on or choose another package.`,
            code: 'training_sold_out',
            trainingPackage: requestedTraining,
          },
          { status: 409 }
        );
      }
      return Response.json(
        { error: 'The selected Steadwell Academy training package is not available. Choose another package or remove it.' },
        { status: 400 }
      );
    }
    trainingPackage = selection.package;
  }
  const trainingOpts = {
    trainingPackage,
    trainingTaxCode: typeof env?.TRAINING_TAX_CODE === 'string' && env.TRAINING_TAX_CODE.trim()
      ? env.TRAINING_TAX_CODE.trim()
      : null,
  };

  let order;
  try {
    order = body?.robotBuild
      ? resolveRoboticsOrderFromBuild(body.robotBuild, body.paymentPlan, stripeMode, taxCode, trainingOpts)
      : resolveOrderFromBuild(body?.build, stripeMode, taxCode, trainingOpts);
  } catch (err) {
    return Response.json({ error: err.message || 'Invalid build configuration.' }, { status: 400 });
  }

  if (!order.items.length || order.subtotalCents <= 0) {
    return Response.json(
      { error: 'No purchasable items in this build yet. Add a priced item to check out.' },
      { status: 400 }
    );
  }

  const promoResult = await resolvePromosForOrder(env.DB, order.items, body?.promos, nowMs);
  if (!promoResult.ok) {
    return Response.json({ error: promoResult.error, itemKey: promoResult.itemKey || null }, { status: 400 });
  }
  const orderWithPromos = { ...order, items: promoResult.items };
  const discountCents = promoResult.totalDiscountCents;
  const netSubtotalCents = Math.max(0, order.subtotalCents - discountCents);
  const promoCodePrimary = promoResult.applied.map((p) => p.code).join(',') || null;
  const promoCodesPublic = promoResult.applied.map(({ code, itemKey, label, discountCents: dc, finalPriceCents }) => ({
    code, itemKey, label, discountCents: dc, finalPriceCents,
  }));

  const shippableNetSubtotalCents = orderWithPromos.items
    .filter((item) => item.shippable !== false)
    .reduce((sum, item) => sum + (item.finalUnitAmountCents ?? item.unitAmountCents) * item.quantity, 0);

  const shippingQuote = order.customShippingOption
    ? {
        amountCents: order.customShippingOption.amountCents || 0,
        displayName: order.customShippingOption.displayName,
        freeShippingApplied: (order.customShippingOption.amountCents || 0) === 0,
        rule: 'custom_freight',
      }
    : computeShippingQuote({ netSubtotalCents: shippableNetSubtotalCents, hasShippable: order.hasShippable, env });
  const shippingCents = shippingQuote.amountCents;
  const orderTotalCents = netSubtotalCents + shippingCents;

  const allowedCountries = parseAllowedCountries(env);
  const origin = resolveAllowedOrigin(request, env);
  const orderId = crypto.randomUUID();
  const orderNumber = makeOrderNumber();
  const freeShippingApplied = order.hasShippable && shippingQuote.freeShippingApplied ? 1 : 0;

  // Attribute the order to the connected HeartBadge member when signed in
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl }).catch(() => ({ connected: false, session: null }));
  const policy = ambassadorPolicy(env, nowMs);
  const rawReferrer = typeof body?.referrer === 'string' && body.referrer.trim()
    ? body.referrer.trim()
    : typeof body?.referralCode === 'string' && body.referralCode.trim()
      ? body.referralCode.trim()
      : '';
  const referralSource = body?.referralSource === 'url' ? 'url' : 'checkout';
  let attribution = null;
  if (stripeMode === 'live' && rawReferrer && policy.enabled) {
    try {
      const refResult = await resolveAmbassadorAttribution(env.DB, {
        referrer: rawReferrer,
        buyerRef: hb.session?.memberRef,
        order: orderWithPromos,
        policy,
        env,
        fetchImpl,
        source: referralSource,
      });
      if (!refResult.found && referralSource === 'checkout') {
        return Response.json(
          { error: `We couldn't find a verified HeartBadge member or referral code matching "${rawReferrer}". Check the spelling or clear the referrer field.` },
          { status: 400 }
        );
      }
      if (refResult.selfReferral && referralSource === 'checkout') {
        return Response.json(
          { error: 'Self-referrals are not eligible for commission. Clear the referrer field to continue.' },
          { status: 400 }
        );
      }
      attribution = refResult.attribution || null;
    } catch {
      return Response.json({ error: 'Referral verification is temporarily unavailable. Please try again later.' }, { status: 503 });
    }
  }
  const buildToStore = hb.connected && hb.session?.memberRef
    ? {
        ...order.build,
        heartbadge: {
          memberRef: hb.session.memberRef,
          handle: hb.session.handle || hb.session.displayId || null,
          displayId: hb.session.displayId || null,
        },
      }
    : order.build;

  await env.DB.prepare(
    `INSERT INTO orders (
      id, order_number, status, stripe_mode, build_json, items_json, later_items_json,
      purpose, purpose_note, currency, subtotal_cents, discount_cents, promo_code, promo_codes_json,
      shipping_cents, tax_cents, total_cents, free_shipping_applied
    ) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, 'usd', ?, ?, ?, ?, ?, 0, ?, ?)`
  )
    .bind(
      orderId,
      orderNumber,
      stripeMode,
      JSON.stringify(buildToStore),
      JSON.stringify(orderWithPromos.items.map(({ key, sku, name, category, unitAmountCents, finalUnitAmountCents, discountCents: itemDiscount, promoCode, quantity, shippable }) => ({
        key,
        sku,
        name,
        category,
        unitAmountCents,
        finalUnitAmountCents: finalUnitAmountCents ?? unitAmountCents,
        discountCents: itemDiscount || 0,
        promoCode: promoCode || null,
        quantity,
        shippable,
      }))),
      JSON.stringify(order.laterItems),
      order.purpose,
      order.purposeNote,
      order.subtotalCents,
      discountCents,
      promoCodePrimary,
      JSON.stringify(promoCodesPublic),
      shippingCents,
      orderTotalCents,
      freeShippingApplied
    )
    .run();

  if (hb.connected && hb.session?.memberRef) {
    await env.DB.prepare(`UPDATE orders SET heartbadge_member_ref = ?, heartbadge_handle = ? WHERE id = ?`)
      .bind(hb.session.memberRef, hb.session.handle || hb.session.displayId || null, orderId)
      .run()
      .catch(() => {});
  }

  // Attribute before creating the Stripe session; never issue an untracked referral checkout.
  if (attribution) {
    try { await recordAmbassadorAttribution(env.DB, orderId, attribution); }
    catch {
      await env.DB.prepare(`UPDATE orders SET status = 'payment_failed' WHERE id = ?`).bind(orderId).run().catch(() => {});
      return Response.json({ error: 'Referral tracking is temporarily unavailable. Please try again later.' }, { status: 503 });
    }
  }

  // Reserve a limited Steadwell Academy training seat first come, first served.
  // The conditional INSERT is atomic, so concurrent checkouts can never oversell a cohort.
  let trainingEnrollment = null;
  if (order.training) {
    let claim;
    try {
      claim = await claimTrainingSeat(env.DB, {
        orderId,
        packageId: order.training.id,
        memberRef: hb.session?.memberRef || null,
        handle: hb.session?.handle || hb.session?.displayId || null,
      });
    } catch (err) {
      await env.DB.prepare(`UPDATE orders SET status = 'payment_failed' WHERE id = ?`).bind(orderId).run().catch(() => {});
      console.error(JSON.stringify({ event: 'training_seat_claim_failed', orderId, message: err.message }));
      return Response.json(
        { error: 'Steadwell Academy training enrollment is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }
    if (!claim.ok) {
      await env.DB.prepare(`UPDATE orders SET status = 'payment_failed' WHERE id = ?`).bind(orderId).run().catch(() => {});
      if (claim.reason === 'sold_out') {
        return Response.json(
          {
            error: `Sorry — ${claim.package?.name || order.training.name} training seats just sold out. Seats are first come, first served — remove the training add-on or choose another package.`,
            code: 'training_sold_out',
            trainingPackage: order.training.id,
          },
          { status: 409 }
        );
      }
      return Response.json(
        { error: 'The selected Steadwell Academy training package is no longer available.' },
        { status: 400 }
      );
    }
    trainingEnrollment = claim.enrollment;
    await logOrderEvent(env.DB, {
      orderId,
      actor: 'customer',
      eventType: 'training_seat_reserved',
      summary: `Reserved one ${order.training.name} training seat (held until payment completes).`,
      data: {
        packageId: order.training.id,
        priceCents: order.training.priceCents,
        enrollmentId: trainingEnrollment?.id || null,
      },
    });
  }

  // Record versioned legal policy acceptance metadata per order (non-breaking default).
  const policyVersion = typeof body?.legalPolicyVersion === 'string' && body.legalPolicyVersion.trim()
    ? body.legalPolicyVersion.trim().slice(0, 40)
    : 'v0.1-draft';
  const accessTermsAccepted = order.checkoutMode === 'subscription' && body?.accessTermsAccepted === true ? 1 : 0;
  const returnWindowDays = order.kind === 'robotics' ? 0 : 30;
  await env.DB.prepare(
    `UPDATE orders
     SET legal_policy_version = ?,
         legal_accepted_at = datetime('now'),
         access_terms_accepted = ?,
         return_window_days = ?,
         warranty_months = 12
     WHERE id = ?`
  )
    .bind(policyVersion, accessTermsAccepted, returnWindowDays, orderId)
    .run()
    .catch(() => {});

  const policiesToLog = ['privacy', 'terms', 'returns', 'warranty'];
  if (order.checkoutMode === 'subscription') policiesToLog.push('access');
  if (order.kind === 'robotics') policiesToLog.push('custom');
  for (const policyId of policiesToLog) {
    await env.DB.prepare(
      `INSERT INTO policy_acceptances (id, order_id, policy_id, policy_version, actor_ref)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(crypto.randomUUID(), orderId, policyId, policyVersion, hb.session?.memberRef || null)
      .run()
      .catch(() => {});
  }

  const sessionParams = buildCheckoutSessionParams({
    order: orderWithPromos,
    orderId,
    orderNumber,
    stripeMode,
    origin,
    allowedCountries,
    shippingQuote,
    taxCode,
    appliedPromos: promoResult.applied,
  });

  try {
    const session = await stripeRequest(secretKey, '/checkout/sessions', {
      method: 'POST',
      form: sessionParams,
      idempotencyKey: `checkout-${orderId}`,
      fetchImpl,
    });

    await env.DB.prepare(
      `UPDATE orders SET stripe_session_id = ?, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(session.id, orderId)
      .run();

    await logOrderEvent(env.DB, {
      orderId,
      actor: 'customer',
      eventType: 'checkout_session_created',
      summary: `Stripe ${stripeMode} checkout session created (${order.items.map((i) => i.name).join(', ')})`,
      data: { sessionId: session.id, stripeMode, subtotalCents: order.subtotalCents, shippingCents, freeShippingApplied: Boolean(freeShippingApplied) },
    });

    console.log(JSON.stringify({
      event: 'checkout_session_created',
      orderId,
      orderNumber,
      stripeMode,
      sessionId: session.id,
      subtotalCents: order.subtotalCents,
      shippingCents,
      freeShippingApplied: Boolean(freeShippingApplied),
    }));

    return Response.json(
      {
        url: session.url,
        orderId,
        orderNumber,
        sessionId: session.id,
        stripeMode,
        shippingCents,
        totalCents: orderTotalCents,
        freeShippingApplied: Boolean(freeShippingApplied),
        training: trainingEnrollment
          ? {
              packageId: trainingEnrollment.packageId,
              packageName: trainingEnrollment.packageName,
              status: trainingEnrollment.status,
            }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error(JSON.stringify({
      event: 'checkout_session_failed',
      orderId,
      orderNumber,
      stripeMode,
      status: err.status || null,
      code: err.code || null,
      message: err.message,
    }));
    await env.DB.prepare(
      `UPDATE orders SET status = 'payment_failed', updated_at = datetime('now') WHERE id = ?`
    )
      .bind(orderId)
      .run()
      .catch(() => {});

    return Response.json(
      { error: 'Unable to start Stripe Checkout right now. Please try again shortly.' },
      { status: 502 }
    );
  }
}

export function onRequestPost(context) {
  return handleCreateCheckout(context);
}
