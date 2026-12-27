import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import { DEFAULT_TAX_CODE } from '../../_lib/catalog.mjs';
import { resolveEmailProviderStatus } from '../../_lib/email-templates.mjs';
import { deriveCookieSecret, getHeartBadgeConfig } from '../../_lib/heartbadge.mjs';
import { parseAllowedCountries, resolveShippingPolicy, stripeModeFromKey } from '../../_lib/stripe.mjs';
import { listTrainingAvailability } from '../../_lib/training.mjs';
import { listOpenMessageThreads, inspectShippingAddress } from '../../_lib/trellis-thread.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const ordersRes = await env.DB.prepare(
    `SELECT status, fulfillment_status, stripe_mode, shipping_name, customer_name, customer_phone, shipping_address_json, total_cents, tax_cents, shipping_cents, amount_refunded_cents, items_json, build_json
     FROM orders`
  ).all();
  const rows = ordersRes.results || [];

  const summary = {
    totalOrders: rows.length,
    paidOrders: 0,
    pendingOrders: 0,
    poRequestedOrders: 0,
    expiredOrders: 0,
    unfulfilledPaid: 0,
    processingOrders: 0,
    shippedOrders: 0,
    deliveredOrders: 0,
    refundedOrders: 0,
    rxAwaitingOrders: 0,
    missingAddressOrders: 0,
    opticalOrders: 0,
    roboticsOrders: 0,
    accessOrders: 0,
    trainingOrders: 0,
    revenueCents: 0,
    taxCents: 0,
    shippingCents: 0,
    bySku: {},
  };

  for (const r of rows) {
    let items = [];
    let build = null;
    try { items = JSON.parse(r.items_json || '[]'); } catch {}
    try { build = r.build_json ? JSON.parse(r.build_json) : null; } catch {}

    const hasLens = items.some((i) => i.key === 'sight-lens' || i.sku === 'steadwell-sight-lens');
    const isRobotics = build?.kind === 'robotics' || items.some((i) => i.key === 'rp1' || i.key === 'rp1-pro');
    const hasAccess = Boolean(build?.accessSubscription) || items.some((i) => i.key === 'access' || String(i.sku || '').startsWith('steadwell-access'));
    const hasTraining = Boolean(build?.trainingPackage) || items.some((i) => i.key === 'training' || String(i.sku || '').startsWith('steadwell-training-'));
    const rxMode = build?.sightLens?.rxMode || build?.opticalAgentOrder?.rxMode || '';

    const hasShippable = items.some((i) => i.shippable !== false);
    let shippingAddress = null;
    try { shippingAddress = r.shipping_address_json ? JSON.parse(r.shipping_address_json) : null; } catch {}
    const shipCheck = inspectShippingAddress(shippingAddress, r.shipping_name || r.customer_name, r.customer_phone);

    if (r.status === 'paid') {
      summary.paidOrders += 1;
      summary.revenueCents += Math.max(0, (r.total_cents || 0) - (r.amount_refunded_cents || 0));
      summary.taxCents += r.tax_cents || 0;
      summary.shippingCents += r.shipping_cents || 0;
      if (r.fulfillment_status === 'unfulfilled') summary.unfulfilledPaid += 1;
      if (hasShippable && ['unfulfilled', 'processing'].includes(r.fulfillment_status) && !shipCheck.complete) {
        summary.missingAddressOrders += 1;
      }
      if (hasLens) {
        summary.opticalOrders += 1;
        if (rxMode === 'send_later' && ['unfulfilled', 'processing'].includes(r.fulfillment_status)) {
          summary.rxAwaitingOrders += 1;
        }
      }
      if (hasAccess) summary.accessOrders += 1;
      if (hasTraining) summary.trainingOrders += 1;
      for (const item of items) {
        const key = item.key || item.sku || 'unknown';
        summary.bySku[key] = (summary.bySku[key] || 0) + (item.quantity || 1);
      }
    } else if (r.status === 'pending') summary.pendingOrders += 1;
    else if (r.status === 'po_requested') summary.poRequestedOrders += 1;
    else if (r.status === 'expired') summary.expiredOrders += 1;
    else if (r.status === 'refunded') summary.refundedOrders += 1;

    if (isRobotics && ['paid', 'po_requested'].includes(r.status)) summary.roboticsOrders += 1;
    if (r.fulfillment_status === 'processing') summary.processingOrders += 1;
    if (r.fulfillment_status === 'shipped') summary.shippedOrders += 1;
    if (r.fulfillment_status === 'delivered') summary.deliveredOrders += 1;
  }

  const customersRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM customers`).first();
  const webhooksRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM webhook_events`).first();
  const catalogRes = await env.DB.prepare(
    `SELECT item_key, sku, name, stripe_product_id, stripe_price_id, unit_amount_cents, shippable, active FROM catalog_items ORDER BY item_key`
  ).all();

  let recentWebhooks = [];
  try {
    const whRes = await env.DB.prepare(
      `SELECT id, event_type, stripe_mode, order_id, processed_at FROM webhook_events ORDER BY processed_at DESC LIMIT 10`
    ).all();
    recentWebhooks = whRes.results || [];
  } catch {}
  const threads = await listOpenMessageThreads(env.DB, 100);
  const openLoopsCount = threads.filter((t) => t.hasOpenLoop).length;
  const awaitingSteadwellCount = threads.filter((t) => t.awaiting === 'steadwell').length;

  const stripeMode = stripeModeFromKey(env?.STRIPE_SECRET_KEY);
  const shipping = resolveShippingPolicy(env);
  const hbCfg = getHeartBadgeConfig(env, request);
  const sessionSecretConfigured = Boolean(await deriveCookieSecret(env));
  const email = resolveEmailProviderStatus(env);
  const training = await listTrainingAvailability(env.DB);

  return Response.json(
    {
      summary: {
        ...summary,
        customersCount: customersRow?.n || 0,
        webhookEventsCount: webhooksRow?.n || 0,
        openLoopsCount,
        awaitingSteadwellCount,
      },
      readiness: {
        stripeSecretConfigured: Boolean(stripeMode),
        stripeMode,
        webhookSecretConfigured: Boolean(typeof env?.STRIPE_WEBHOOK_SECRET === 'string' && env.STRIPE_WEBHOOK_SECRET.trim()),
        adminTokenConfigured: Boolean(typeof env?.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()),
        email,
        heartbadge: {
          rpId: hbCfg.rpId,
          apiBase: hbCfg.apiBase,
          heartcodeEnabled: hbCfg.heartcodeEnabled,
          passkeysEnabled: hbCfg.passkeysEnabled,
          oidcEnabled: hbCfg.oidcEnabled,
          sessionSecretConfigured,
          adminUsers: hbCfg.adminUsers,
        },
        taxCode: env?.STRIPE_TAX_CODE || DEFAULT_TAX_CODE,
        allowedShippingCountries: parseAllowedCountries(env),
        shipping,
        siteUrl: env?.SITE_URL || 'https://shop.steadwell.solutions',
      },
      catalog: catalogRes.results || [],
      training,
      recentWebhooks,
    },
    { headers: adminHeaders() }
  );
}
