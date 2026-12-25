import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import { DEFAULT_TAX_CODE } from '../../_lib/catalog.mjs';
import { getHeartBadgeConfig } from '../../_lib/heartbadge.mjs';
import { parseAllowedCountries, resolveShippingPolicy, stripeModeFromKey } from '../../_lib/stripe.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const ordersRes = await env.DB.prepare(
    `SELECT status, fulfillment_status, stripe_mode, total_cents, tax_cents, shipping_cents, amount_refunded_cents, items_json
     FROM orders`
  ).all();
  const rows = ordersRes.results || [];

  const summary = {
    totalOrders: rows.length,
    paidOrders: 0,
    pendingOrders: 0,
    unfulfilledPaid: 0,
    processingOrders: 0,
    shippedOrders: 0,
    deliveredOrders: 0,
    refundedOrders: 0,
    revenueCents: 0,
    taxCents: 0,
    bySku: {},
  };

  for (const r of rows) {
    if (r.status === 'paid') {
      summary.paidOrders += 1;
      summary.revenueCents += Math.max(0, (r.total_cents || 0) - (r.amount_refunded_cents || 0));
      summary.taxCents += r.tax_cents || 0;
      if (r.fulfillment_status === 'unfulfilled') summary.unfulfilledPaid += 1;
    } else if (r.status === 'pending') summary.pendingOrders += 1;
    else if (r.status === 'refunded') summary.refundedOrders += 1;

    if (r.fulfillment_status === 'processing') summary.processingOrders += 1;
    if (r.fulfillment_status === 'shipped') summary.shippedOrders += 1;
    if (r.fulfillment_status === 'delivered') summary.deliveredOrders += 1;

    if (r.status === 'paid') {
      let items = [];
      try { items = JSON.parse(r.items_json || '[]'); } catch {}
      for (const item of items) {
        const key = item.key || item.sku || 'unknown';
        summary.bySku[key] = (summary.bySku[key] || 0) + (item.quantity || 1);
      }
    }
  }

  const customersRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM customers`).first();
  const webhooksRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM webhook_events`).first();
  const catalogRes = await env.DB.prepare(
    `SELECT item_key, sku, name, stripe_product_id, stripe_price_id, unit_amount_cents, shippable, active FROM catalog_items ORDER BY item_key`
  ).all();

  const stripeMode = stripeModeFromKey(env?.STRIPE_SECRET_KEY);
  const shipping = resolveShippingPolicy(env);
  const hbCfg = getHeartBadgeConfig(env, request);

  return Response.json(
    {
      summary: {
        ...summary,
        customersCount: customersRow?.n || 0,
        webhookEventsCount: webhooksRow?.n || 0,
      },
      readiness: {
        stripeSecretConfigured: Boolean(stripeMode),
        stripeMode,
        webhookSecretConfigured: Boolean(typeof env?.STRIPE_WEBHOOK_SECRET === 'string' && env.STRIPE_WEBHOOK_SECRET.trim()),
        adminTokenConfigured: Boolean(typeof env?.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()),
        heartbadge: {
          rpId: hbCfg.rpId,
          heartcodeEnabled: hbCfg.heartcodeEnabled,
          oidcEnabled: hbCfg.oidcEnabled,
          adminUsers: hbCfg.adminUsers,
        },
        taxCode: env?.STRIPE_TAX_CODE || DEFAULT_TAX_CODE,
        allowedShippingCountries: parseAllowedCountries(env),
        shipping,
        siteUrl: env?.SITE_URL || 'https://shop.steadwell.solutions',
      },
      catalog: catalogRes.results || [],
    },
    { headers: adminHeaders() }
  );
}
