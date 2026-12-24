import test from 'node:test';
import assert from 'node:assert/strict';
import { products, seed } from './dist/model.mjs';
import { resolveOrderFromBuild, stripeCatalog } from './functions/_lib/catalog.mjs';
import {
  computeStripeSignature,
  encodeStripeForm,
  isFreeShippingActive,
  resolveAllowedOrigin,
  stripeModeFromKey,
  verifyStripeSignature,
} from './functions/_lib/stripe.mjs';
import { handleCreateCheckout } from './functions/api/checkout.js';
import { handleGetOrder } from './functions/api/order.js';
import { handleStripeWebhook } from './functions/api/stripe/webhook.js';

function createMockDb() {
  const orders = new Map();
  const webhookEvents = new Map();

  function matchOrder(query, params) {
    if (query.includes('WHERE stripe_session_id = ? OR id = ?')) {
      for (const row of orders.values()) {
        if ((params[0] && row.stripe_session_id === params[0]) || (params[1] && row.id === params[1])) {
          return { ...row };
        }
      }
      return null;
    }
    if (query.includes('WHERE stripe_session_id = ?')) {
      for (const row of orders.values()) {
        if (row.stripe_session_id === params[0]) return { ...row };
      }
      return null;
    }
    if (query.includes('WHERE stripe_payment_intent_id = ?')) {
      for (const row of orders.values()) {
        if (row.stripe_payment_intent_id === params[0]) return { ...row };
      }
      return null;
    }
    return null;
  }

  return {
    orders,
    webhookEvents,
    prepare(sql) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      return {
        params: [],
        bind(...args) {
          this.params = args;
          return this;
        },
        async first() {
          if (normalized.includes('FROM webhook_events WHERE id = ?')) {
            return webhookEvents.get(this.params[0]) || null;
          }
          if (normalized.includes('FROM orders')) {
            return matchOrder(normalized, this.params);
          }
          return null;
        },
        async run() {
          if (normalized.startsWith('INSERT INTO orders')) {
            const [
              id, order_number, stripe_mode, build_json, items_json, later_items_json,
              purpose, purpose_note, subtotal_cents, total_cents, free_shipping_applied,
            ] = this.params;
            orders.set(id, {
              id,
              order_number,
              status: 'pending',
              stripe_mode,
              stripe_session_id: null,
              stripe_payment_intent_id: null,
              customer_email: null,
              customer_name: null,
              shipping_name: null,
              shipping_address_json: null,
              shipping_country: null,
              build_json,
              items_json,
              later_items_json,
              purpose,
              purpose_note,
              currency: 'usd',
              subtotal_cents,
              shipping_cents: 0,
              tax_cents: 0,
              total_cents,
              free_shipping_applied,
              paid_at: null,
              created_at: '2026-12-24T22:00:00Z',
              updated_at: '2026-12-24T22:00:00Z',
            });
            return { success: true };
          }
          if (normalized.startsWith('UPDATE orders SET stripe_session_id = ?')) {
            const [sessionId, id] = this.params;
            const row = orders.get(id);
            if (row) row.stripe_session_id = sessionId;
            return { success: true };
          }
          if (normalized.startsWith("UPDATE orders SET status = 'payment_failed'")) {
            const [id] = this.params;
            const row = orders.get(id);
            if (row) row.status = 'payment_failed';
            return { success: true };
          }
          if (normalized.startsWith("UPDATE orders SET status = 'refunded'")) {
            const [id] = this.params;
            const row = orders.get(id);
            if (row) row.status = 'refunded';
            return { success: true };
          }
          if (normalized.includes('SET status = CASE WHEN status = \'refunded\'')) {
            const [
              nextStatus, sessionId, piId, email, name, shipName, shipAddr,
              shipCountry, shipCents, taxCents, totalCents, paidCheck, id,
            ] = this.params;
            const row = orders.get(id);
            if (row) {
              if (row.status !== 'refunded') row.status = nextStatus;
              row.stripe_session_id ||= sessionId;
              row.stripe_payment_intent_id = piId || row.stripe_payment_intent_id;
              row.customer_email = email || row.customer_email;
              row.customer_name = name || row.customer_name;
              row.shipping_name = shipName || row.shipping_name;
              row.shipping_address_json = shipAddr || row.shipping_address_json;
              row.shipping_country = shipCountry || row.shipping_country;
              row.shipping_cents = shipCents;
              row.tax_cents = taxCents;
              if (totalCents !== null) row.total_cents = totalCents;
              if (paidCheck === 'paid' && !row.paid_at) row.paid_at = '2026-12-24T22:01:00Z';
            }
            return { success: true };
          }
          if (normalized.startsWith('INSERT OR IGNORE INTO webhook_events')) {
            const [id, event_type, stripe_mode, order_id, payload_json] = this.params;
            if (order_id !== null && !orders.has(order_id)) {
              throw new Error('FOREIGN KEY constraint failed');
            }
            if (!webhookEvents.has(id)) {
              webhookEvents.set(id, { id, event_type, stripe_mode, order_id, payload_json });
            }
            return { success: true };
          }
          return { success: true };
        },
      };
    },
  };
}

test('Server catalog aligns with storefront products and omits unpriced items from checkout', () => {
  for (const key of Object.keys(products)) {
    if (key === 'smol') continue;
    assert.ok(stripeCatalog[key], `Missing stripeCatalog entry for ${key}`);
  }
  const order = resolveOrderFromBuild({ ...seed(), extras: ['sight', 'sound', 'duck'] }, 'live');
  assert.deepEqual(order.items.map((i) => i.key), ['terminal', 'sight']);
  assert.equal(order.subtotalCents, 99800);
  assert.deepEqual(order.laterItems.map((i) => i.key), ['sound', 'duck']);
});

test('Stripe helper functions encode nested params, detect mode, enforce holiday window and origin allowlist', () => {
  const form = encodeStripeForm({
    mode: 'payment',
    automatic_tax: { enabled: true },
    line_items: [{ price: 'price_123', quantity: 1 }],
  });
  assert.equal(form.get('automatic_tax[enabled]'), 'true');
  assert.equal(form.get('line_items[0][price]'), 'price_123');
  assert.equal(stripeModeFromKey('sk_live_abc'), 'live');
  assert.equal(stripeModeFromKey('sk_test_abc'), 'test');
  assert.equal(stripeModeFromKey('bad_key'), null);

  assert.equal(isFreeShippingActive({}, Date.parse('2026-12-24T17:00:00-05:00')).active, true);
  assert.equal(isFreeShippingActive({}, Date.parse('2026-12-31T23:59:00-05:00')).active, true);
  assert.equal(isFreeShippingActive({}, Date.parse('2027-01-01T00:00:01-05:00')).active, false);

  const env = { SITE_URL: 'https://steadwell-shop-v3.pages.dev' };
  assert.equal(
    resolveAllowedOrigin(new Request('https://steadwell-shop-v3.pages.dev/api/checkout', { headers: { origin: 'https://shop.steadwell.solutions' } }), env),
    'https://shop.steadwell.solutions'
  );
  assert.equal(
    resolveAllowedOrigin(new Request('https://steadwell-shop-v3.pages.dev/api/checkout', { headers: { origin: 'https://evil.example' } }), env),
    'https://steadwell-shop-v3.pages.dev'
  );
});

test('Stripe webhook signature verification checks HMAC, rotation, tampering, and timestamp tolerance', async () => {
  const body = '{"id":"evt_1","type":"checkout.session.completed"}';
  const secret = 'whsec_test_secret';
  const now = 1798150000;
  const sig = await computeStripeSignature(secret, String(now), body);

  assert.equal((await verifyStripeSignature(body, `t=${now},v1=${sig}`, secret, { nowSeconds: now })).ok, true);
  assert.equal((await verifyStripeSignature(body, `t=${now},v1=deadbeef,v1=${sig}`, secret, { nowSeconds: now })).ok, true);
  assert.equal((await verifyStripeSignature(body + ' ', `t=${now},v1=${sig}`, secret, { nowSeconds: now })).ok, false);
  assert.equal((await verifyStripeSignature(body, `t=${now - 400},v1=${sig}`, secret, { nowSeconds: now })).ok, false);
  assert.equal((await verifyStripeSignature(body, null, secret, { nowSeconds: now })).ok, false);
});

test('POST /api/checkout ignores client prices, enforces US holiday free shipping, and persists order', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (url, init) => {
    assert.equal(url, 'https://api.stripe.com/v1/checkout/sessions');
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_live_123456', url: 'https://checkout.stripe.com/c/pay/cs_live_123456' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_live_fake_for_unit_test',
    ALLOWED_SHIPPING_COUNTRIES: 'US',
    FREE_SHIPPING_UNTIL: '2026-12-31T23:59:59-05:00',
    SITE_URL: 'https://shop.steadwell.solutions',
  };
  const req = new Request('https://shop.steadwell.solutions/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://shop.steadwell.solutions' },
    body: JSON.stringify({
      build: { main: 'sight', brain: 'smol', extras: ['terminal', 'sound'], price: 1 },
    }),
  });
  const res = await handleCreateCheckout({
    request: req,
    env,
    fetchImpl,
    nowMs: Date.parse('2026-12-24T17:00:00-05:00'),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.sessionId, 'cs_live_123456');
  assert.equal(data.stripeMode, 'live');
  assert.equal(data.freeShippingApplied, true);
  assert.equal(capturedBody.get('automatic_tax[enabled]'), 'true');
  assert.equal(capturedBody.get('shipping_address_collection[allowed_countries][0]'), 'US');
  assert.equal(capturedBody.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0');
  assert.equal(capturedBody.get('line_items[0][price]'), 'price_1UYF1vEXI0uHuSUFAifG5QmY');
  assert.equal(capturedBody.get('line_items[1][price]'), 'price_1UXPLiEXI0uHuSUFTXGXNtsz');

  const stored = db.orders.get(data.orderId);
  assert.equal(stored.subtotal_cents, 99800);
  assert.equal(stored.status, 'pending');
});

test('POST /api/checkout uses price_data in test mode and webhook + order endpoints handle full lifecycle', async () => {
  const db = createMockDb();
  let capturedBody = null;
  const fetchImpl = async (_url, init) => {
    capturedBody = new URLSearchParams(init.body);
    return new Response(JSON.stringify({ id: 'cs_test_999', url: 'https://checkout.stripe.com/c/pay/cs_test_999' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const env = {
    DB: db,
    STRIPE_SECRET_KEY: 'sk_test_fake_for_unit_test',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
    SITE_URL: 'https://steadwell-shop-v3.pages.dev',
  };
  const createRes = await handleCreateCheckout({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ build: { main: 'terminal', brain: 'smol', extras: [] } }),
    }),
    env,
    fetchImpl,
    nowMs: Date.parse('2026-12-24T17:00:00-05:00'),
  });
  const created = await createRes.json();
  assert.equal(created.stripeMode, 'test');
  assert.equal(capturedBody.get('line_items[0][price_data][unit_amount]'), '49900');
  assert.equal(capturedBody.get('line_items[0][price_data][product_data][tax_code]'), 'txcd_10000000');

  const now = 1798150000;
  const completedEvent = JSON.stringify({
    id: 'evt_completed_1',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_test_999',
        payment_intent: 'pi_test_999',
        payment_status: 'paid',
        amount_total: 52894,
        total_details: { amount_shipping: 0, amount_tax: 2994 },
        customer_details: { email: 'buyer@example.com', name: 'Test Buyer' },
        collected_information: {
          shipping_details: {
            name: 'Test Buyer',
            address: { country: 'US', state: 'PA', city: 'King of Prussia', postal_code: '19406' },
          },
        },
        metadata: { order_id: created.orderId },
      },
    },
  });
  const sig = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), completedEvent);
  const whRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sig}` },
      body: completedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(whRes.status, 200);
  assert.equal(db.orders.get(created.orderId).status, 'paid');

  // Duplicate event is safely ignored
  const dupRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sig}` },
      body: completedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal((await dupRes.json()).duplicate, true);

  // Unrelated account event does not violate foreign keys
  const unrelatedEvent = JSON.stringify({
    id: 'evt_other_1',
    type: 'checkout.session.completed',
    livemode: false,
    data: { object: { id: 'cs_test_other', metadata: { order_id: 'nonexistent-order' } } },
  });
  const sigOther = await computeStripeSignature(env.STRIPE_WEBHOOK_SECRET, String(now), unrelatedEvent);
  const otherRes = await handleStripeWebhook({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': `t=${now},v1=${sigOther}` },
      body: unrelatedEvent,
    }),
    env,
    nowSeconds: now,
  });
  assert.equal(otherRes.status, 200);

  // Public receipt endpoint returns order totals without leaking PII
  const orderRes = await handleGetOrder({
    request: new Request('https://steadwell-shop-v3.pages.dev/api/order?session_id=cs_test_999'),
    env,
  });
  assert.equal(orderRes.status, 200);
  const { order } = await orderRes.json();
  assert.equal(order.status, 'paid');
  assert.equal(order.taxCents, 2994);
  assert.equal(order.totalCents, 52894);
  assert.equal(order.customerEmail, undefined);
  assert.equal(order.shippingAddress, undefined);
});
