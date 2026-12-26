import { calculateShipping, FLAT_SHIPPING_CENTS, SHIPPING_THRESHOLD_CENTS } from '../../dist/model.mjs';
import { DEFAULT_FREE_SHIPPING_UNTIL, DEFAULT_TAX_CODE } from './catalog.mjs';

export const DEFAULT_SHIPPING_TAX_CODE = 'txcd_92010001';
const STRIPE_API_BASE = 'https://api.stripe.com/v1';

export function stripeModeFromKey(secretKey) {
  if (typeof secretKey !== 'string') return null;
  const trimmed = secretKey.trim();
  if (trimmed.startsWith('sk_live_') || trimmed.startsWith('rk_live_')) return 'live';
  if (trimmed.startsWith('sk_test_') || trimmed.startsWith('rk_test_')) return 'test';
  return null;
}

export function parseAllowedCountries(env) {
  const raw = typeof env?.ALLOWED_SHIPPING_COUNTRIES === 'string' ? env.ALLOWED_SHIPPING_COUNTRIES : 'US';
  const list = raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]{2}$/.test(s));
  return list.length ? list : ['US'];
}

export function isFreeShippingActive(env, nowMs = Date.now()) {
  const untilRaw = typeof env?.FREE_SHIPPING_UNTIL === 'string' && env.FREE_SHIPPING_UNTIL.trim()
    ? env.FREE_SHIPPING_UNTIL.trim()
    : DEFAULT_FREE_SHIPPING_UNTIL;
  const untilMs = Date.parse(untilRaw);
  if (!Number.isFinite(untilMs)) return { active: false, until: untilRaw };
  return { active: nowMs <= untilMs, until: untilRaw };
}

function parseNonNegInt(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export function resolveShippingPolicy(env) {
  const thresholdCents = parseNonNegInt(env?.FLAT_SHIPPING_THRESHOLD_CENTS, SHIPPING_THRESHOLD_CENTS);
  const flatRateCents = parseNonNegInt(env?.FLAT_SHIPPING_AMOUNT_CENTS, FLAT_SHIPPING_CENTS);
  return {
    mode: 'flat_over_threshold',
    thresholdCents,
    flatRateCents,
    currency: 'usd',
    taxCode: DEFAULT_SHIPPING_TAX_CODE,
    taxBehavior: 'exclusive',
    label: `$${(flatRateCents / 100).toFixed(flatRateCents % 100 ? 2 : 0)} flat US shipping on orders over $${(thresholdCents / 100).toFixed(thresholdCents % 100 ? 2 : 0)}`,
  };
}

export function computeShippingQuote({ netSubtotalCents, hasShippable, env }) {
  const policy = resolveShippingPolicy(env);
  const calc = calculateShipping(netSubtotalCents, hasShippable, policy.thresholdCents, policy.flatRateCents);
  return {
    ...calc,
    displayName: calc.amountCents > 0 ? 'Flat-Rate US Shipping' : 'Free US Shipping',
    taxCode: policy.taxCode,
    taxBehavior: policy.taxBehavior,
    minBusinessDays: 5,
    maxBusinessDays: 10,
  };
}

export function resolveAllowedOrigin(request, env) {
  const fallback = (typeof env?.SITE_URL === 'string' && env.SITE_URL.trim())
    ? env.SITE_URL.trim().replace(/\/+$/, '')
    : 'https://steadwell-shop-v3.pages.dev';

  const candidates = [request.headers.get('origin'), request.url].filter(Boolean);
  for (const raw of candidates) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    const { protocol, hostname, origin } = url;
    const isLocal = protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1');
    const isShopDomain = protocol === 'https:' && (
      hostname === 'shop.steadwell.solutions' ||
      hostname === 'steadwell-shop-v3.pages.dev' ||
      hostname.endsWith('.steadwell-shop-v3.pages.dev')
    );
    let matchesSiteUrl = false;
    try {
      matchesSiteUrl = origin === new URL(fallback).origin;
    } catch {}
    if (isLocal || isShopDomain || matchesSiteUrl) {
      return origin;
    }
  }
  return fallback;
}

export function encodeStripeForm(input, prefix = '', out = new URLSearchParams()) {
  if (input === null || input === undefined) return out;
  if (Array.isArray(input)) {
    input.forEach((value, idx) => {
      encodeStripeForm(value, `${prefix}[${idx}]`, out);
    });
    return out;
  }
  if (typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || value === null) continue;
      const next = prefix ? `${prefix}[${key}]` : key;
      encodeStripeForm(value, next, out);
    }
    return out;
  }
  out.append(prefix, typeof input === 'boolean' ? (input ? 'true' : 'false') : String(input));
  return out;
}

export function buildCheckoutSessionParams({
  order,
  orderId,
  orderNumber,
  stripeMode,
  origin,
  allowedCountries,
  shippingQuote = null,
  freeShipping = null,
  taxCode,
  appliedPromos = [],
}) {
  const effectiveTaxCode = taxCode || DEFAULT_TAX_CODE;
  const useSingleStripePromo =
    stripeMode === 'live' &&
    appliedPromos.length === 1 &&
    Boolean(appliedPromos[0].stripePromotionCodeId);
  const useDiscountedPriceData = appliedPromos.length > 0 && !useSingleStripePromo;

  const isSubscription = order.checkoutMode === 'subscription' || order.items.some((item) => Boolean(item.recurring));
  const lineItems = order.items.map((item) => {
    if (!item.forceDynamicPrice && !useDiscountedPriceData && stripeMode === 'live' && item.stripePriceId) {
      return { price: item.stripePriceId, quantity: item.quantity };
    }
    const unitAmount = useDiscountedPriceData && Number.isInteger(item.finalUnitAmountCents)
      ? item.finalUnitAmountCents
      : item.unitAmountCents;
    const itemName = useDiscountedPriceData && item.promoCode
      ? `${item.name} (${item.promoCode})`
      : item.name;
    const priceData = {
      currency: 'usd',
      unit_amount: unitAmount,
      tax_behavior: 'exclusive',
      ...(item.recurring ? { recurring: { interval: item.recurring.interval } } : {}),
    };
    if (stripeMode === 'live' && item.forceDynamicPrice && item.stripeProductId) {
      priceData.product = item.stripeProductId;
    } else {
      priceData.product_data = {
        name: itemName,
        tax_code: item.taxCode || effectiveTaxCode,
        metadata: {
          shop_key: item.key,
          sku: item.sku || '',
          promo_code: item.promoCode || '',
          source: 'shop-v3',
        },
      };
    }
    return {
      quantity: item.quantity,
      price_data: priceData,
    };
  });

  // Stripe Checkout rejects shipping_options in subscription mode; bill flat shipping as a one-time line item.
  if (isSubscription && order.hasShippable && shippingQuote?.amountCents > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: shippingQuote.amountCents,
        tax_behavior: shippingQuote.taxBehavior || 'exclusive',
        product_data: {
          name: shippingQuote.displayName || 'Flat-Rate US Shipping',
          tax_code: shippingQuote.taxCode || DEFAULT_SHIPPING_TAX_CODE,
          metadata: {
            shop_key: 'shipping',
            sku: 'us-flat-shipping',
            source: 'shop-v3',
          },
        },
      },
    });
  }

  const promoCodesSummary = appliedPromos.map((p) => p.code).join(',');
  const returnHash = typeof order.returnHash === 'string' && order.returnHash.startsWith('#') ? order.returnHash : '';
  const sharedMeta = {
    source: 'shop-v3',
    order_id: orderId,
    order_number: orderNumber,
    promo_codes: promoCodesSummary.slice(0, 200),
    ...(order.accessPlan ? { access_plan: order.accessPlan } : {}),
  };
  const params = {
    mode: isSubscription ? 'subscription' : 'payment',
    line_items: lineItems,
    automatic_tax: { enabled: true },
    billing_address_collection: 'auto',
    ...(!isSubscription ? { customer_creation: 'if_required' } : {}),
    phone_number_collection: { enabled: true },
    client_reference_id: orderId,
    success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}${returnHash}`,
    cancel_url: `${origin}/?checkout=canceled&order=${encodeURIComponent(orderNumber)}${returnHash}`,
    metadata: {
      ...sharedMeta,
      order_kind: order.kind || (isSubscription ? 'steadwellian_subscription' : 'steadwellian'),
      payment_plan: order.paymentPlan || (isSubscription ? `subscription_${order.accessPlan || 'monthly'}` : 'full'),
      purpose: order.purpose.slice(0, 100),
      item_keys: order.items.map((i) => i.key).join(',').slice(0, 400),
      ...(order.sightLensSummary ? { sight_lens: order.sightLensSummary.slice(0, 200) } : {}),
    },
    ...(isSubscription
      ? { subscription_data: { metadata: sharedMeta } }
      : { payment_intent_data: { metadata: sharedMeta } }),
  };

  if (useSingleStripePromo) {
    params.discounts = [{ promotion_code: appliedPromos[0].stripePromotionCodeId }];
  } else if (appliedPromos.length === 0) {
    params.allow_promotion_codes = true;
  }

  if (order.hasShippable) {
    params.shipping_address_collection = {
      allowed_countries: allowedCountries,
    };
    if (!isSubscription) {
      if (order.customShippingOption) {
        params.shipping_options = [
          {
            shipping_rate_data: {
              type: 'fixed_amount',
              fixed_amount: { amount: order.customShippingOption.amountCents || 0, currency: 'usd' },
              display_name: order.customShippingOption.displayName,
              delivery_estimate: {
                minimum: { unit: 'business_day', value: order.customShippingOption.minBusinessDays || 20 },
                maximum: { unit: 'business_day', value: order.customShippingOption.maxBusinessDays || 45 },
              },
            },
          },
        ];
      } else if (shippingQuote) {
        params.shipping_options = [
          {
            shipping_rate_data: {
              type: 'fixed_amount',
              fixed_amount: { amount: shippingQuote.amountCents, currency: 'usd' },
              display_name: shippingQuote.displayName,
              tax_behavior: shippingQuote.taxBehavior || 'exclusive',
              tax_code: shippingQuote.taxCode || DEFAULT_SHIPPING_TAX_CODE,
              delivery_estimate: {
                minimum: { unit: 'business_day', value: shippingQuote.minBusinessDays || 5 },
                maximum: { unit: 'business_day', value: shippingQuote.maxBusinessDays || 10 },
              },
            },
          },
        ];
      } else if (freeShipping?.active) {
        params.shipping_options = [
          {
            shipping_rate_data: {
              type: 'fixed_amount',
              fixed_amount: { amount: 0, currency: 'usd' },
              display_name: 'Free US Shipping',
              tax_behavior: 'exclusive',
              tax_code: DEFAULT_SHIPPING_TAX_CODE,
              delivery_estimate: {
                minimum: { unit: 'business_day', value: 5 },
                maximum: { unit: 'business_day', value: 10 },
              },
            },
          },
        ];
      }
    }
  }

  return params;
}

export async function stripeRequest(secretKey, path, { method = 'GET', form = null, idempotencyKey = null, fetchImpl = fetch } = {}) {
  const headers = {
    Authorization: `Bearer ${secretKey}`,
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  let body;
  if (form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = form instanceof URLSearchParams ? form.toString() : encodeStripeForm(form).toString();
  }
  const response = await fetchImpl(`${STRIPE_API_BASE}${path}`, { method, headers, body });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: { message: 'Unexpected non-JSON response from Stripe.' } };
  }
  if (!response.ok) {
    const err = new Error(json?.error?.message || `Stripe request failed (${response.status}).`);
    err.status = response.status;
    err.code = json?.error?.code || null;
    throw err;
  }
  return json;
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bufferToHex(buf) {
  return [...new Uint8Array(buf)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function computeStripeSignature(secret, timestamp, rawBody) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${rawBody}`));
  return bufferToHex(sig);
}

export async function verifyStripeSignature(rawBody, header, secret, { toleranceSeconds = 300, nowSeconds = Math.floor(Date.now() / 1000) } = {}) {
  if (!header || !secret) return { ok: false, reason: 'missing_signature_or_secret' };
  const parts = header.split(',').map((part) => part.trim());
  let timestamp = null;
  const signatures = [];
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx);
    const value = part.slice(idx + 1);
    if (key === 't') timestamp = value;
    else if (key === 'v1' && /^[0-9a-f]+$/i.test(value)) signatures.push(value.toLowerCase());
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) {
    return { ok: false, reason: 'malformed_header' };
  }
  const ts = Number(timestamp);
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) {
    return { ok: false, reason: 'timestamp_outside_tolerance' };
  }
  const expected = await computeStripeSignature(secret, timestamp, rawBody);
  const matched = signatures.some((sig) => timingSafeEqualHex(sig, expected));
  return matched ? { ok: true, timestamp: ts } : { ok: false, reason: 'signature_mismatch' };
}

export function extractSessionDetails(session) {
  const shipping = session?.collected_information?.shipping_details || session?.shipping_details || null;
  const customer = session?.customer_details || null;
  const shippingAddress = shipping?.address || customer?.address || null;
  return {
    paymentIntentId: typeof session?.payment_intent === 'string'
      ? session.payment_intent
      : session?.payment_intent?.id || null,
    subscriptionId: typeof session?.subscription === 'string'
      ? session.subscription
      : session?.subscription?.id || null,
    sessionMode: session?.mode || 'payment',
    customerEmail: customer?.email || session?.customer_email || null,
    customerName: customer?.name || null,
    customerPhone: shipping?.phone || customer?.phone || null,
    shippingName: shipping?.name || customer?.name || null,
    shippingAddressJson: shippingAddress ? JSON.stringify(shippingAddress) : null,
    shippingCountry: shippingAddress?.country || null,
    subtotalCents: Number.isInteger(session?.amount_subtotal) ? session.amount_subtotal : null,
    discountCents: Number.isInteger(session?.total_details?.amount_discount) ? session.total_details.amount_discount : 0,
    shippingCents: Number.isInteger(session?.total_details?.amount_shipping) ? session.total_details.amount_shipping : 0,
    taxCents: Number.isInteger(session?.total_details?.amount_tax) ? session.total_details.amount_tax : 0,
    totalCents: Number.isInteger(session?.amount_total) ? session.amount_total : null,
    paymentStatus: session?.payment_status || null,
    sessionStatus: session?.status || null,
  };
}
