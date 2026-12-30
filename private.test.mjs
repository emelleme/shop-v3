import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPAIGN_SNAPSHOT,
  EXTERNAL_CROWDFUNDING_LISTING,
  PURISM_CAMPAIGN_URL,
  PURISM_HARDWARE_CATALOG,
  computeCommunityPlan,
  isExternalCrowdfundingPayload,
} from './dist/private-model.mjs';
import { externalCrowdfundingSnapshot, externalPurismHardwareSnapshot } from './functions/_lib/catalog.mjs';
import { resolveCommissionRegistry, PERMANENTLY_EXCLUDED_SKUS } from './functions/_lib/commission-registry.mjs';
import { handleCreateCheckout } from './functions/api/checkout.js';
import { handleCreateFreedomPledge, handleGetFreedomPledge } from './functions/api/private/pledge.js';
import { handleVanityReferral } from './functions/[handle].js';

function createMockPledgeDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('COUNT(*) AS supporters_count')) {
                const matching = rows.filter((r) => r.campaign_id === args[0]);
                return {
                  supporters_count: matching.length,
                  total_units: matching.reduce((s, r) => s + r.units, 0),
                  ordered_count: matching.filter((r) => r.pledge_status === 'ordered_on_purism').length,
                  ordered_units: matching
                    .filter((r) => r.pledge_status === 'ordered_on_purism')
                    .reduce((s, r) => s + r.units, 0),
                };
              }
              if (sql.includes('heartbadge_member_ref = ?')) {
                return rows.find((r) => r.campaign_id === args[0] && r.heartbadge_member_ref === args[1]) || null;
              }
              if (sql.includes('email = ?')) {
                return rows.find((r) => r.campaign_id === args[0] && r.email === args[1]) || null;
              }
              return null;
            },
            async run() {
              if (sql.startsWith('INSERT INTO freedom_pledges')) {
                rows.push({
                  id: args[0],
                  campaign_id: args[1],
                  heartbadge_member_ref: args[2],
                  handle: args[3],
                  display_name: args[4],
                  email: args[5],
                  units: args[6],
                  pledge_status: args[7],
                  purism_acknowledged: 1,
                  note: args[8],
                  created_at: args[9],
                  updated_at: args[10],
                });
                return { success: true };
              }
              if (sql.startsWith('UPDATE freedom_pledges')) {
                const id = args[8];
                const existing = rows.find((r) => r.id === id);
                if (existing) {
                  existing.handle = args[0] ?? existing.handle;
                  existing.display_name = args[1] ?? existing.display_name;
                  existing.email = args[2] ?? existing.email;
                  existing.heartbadge_member_ref = args[3] ?? existing.heartbadge_member_ref;
                  existing.units = args[4];
                  existing.pledge_status = args[5];
                  existing.note = args[6] ?? existing.note;
                  existing.updated_at = args[7];
                }
                return { success: true };
              }
              return { success: true };
            },
          };
        },
      };
    },
  };
}

test('external crowdfunding listing matches non-custodial schema and is excluded from commissions', () => {
  const snap = externalCrowdfundingSnapshot();
  const item = snap['purism-librem-5-v2'];
  assert.ok(item);
  assert.equal(item.type, 'external_crowdfunding');
  assert.equal(item.manufacturer, 'Purism');
  assert.equal(item.product, 'Librem 5 v2');
  assert.equal(item.price, 1599);
  assert.equal(item.currency, 'USD');
  assert.equal(item.checkout, 'external');
  assert.equal(item.deliveryGuaranteed, false);
  assert.equal(item.refundable, false);
  assert.equal(item.ambassadorCommission, false);
  assert.equal(item.partnershipStatus, 'proposed');
  assert.equal(item.campaignUrl, PURISM_CAMPAIGN_URL);

  assert.equal(PERMANENTLY_EXCLUDED_SKUS.has('purism-librem-5-v2'), true);
  const reg = resolveCommissionRegistry({});
  const skuRow = reg.entries.find((s) => s.sku === 'purism-librem-5-v2');
  assert.ok(skuRow);
  assert.equal(skuRow.excluded, true);
  assert.equal(skuRow.rateBps, 0);

  // All 9 Purism hardware items are exposed as non-custodial external listings and excluded (0%) from commissions.
  const fullSnap = externalPurismHardwareSnapshot();
  assert.equal(Object.keys(fullSnap).length, PURISM_HARDWARE_CATALOG.length);
  for (const id of [
    'purism-librem-5-v2',
    'purism-liberty-phone',
    'purism-librem-5',
    'purism-librem-16',
    'purism-librem-14',
    'purism-librem-11',
    'purism-librem-mini',
    'purism-librem-server',
    'purism-librem-key',
  ]) {
    assert.ok(fullSnap[id], `missing ${id}`);
    assert.equal(fullSnap[id].checkout, 'external');
    assert.equal(fullSnap[id].ambassadorCommission, false);
    assert.equal(PERMANENTLY_EXCLUDED_SKUS.has(id), true);
    const entry = reg.entries.find((s) => s.sku === id);
    assert.ok(entry);
    assert.equal(entry.excluded, true);
    assert.equal(entry.rateBps, 0);
  }
});

test('retail checkout rejects other external Purism hardware SKUs with direct puri.sm links', async () => {
  const req = new Request('https://shop.steadwell.solutions/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: 'purism-librem-16' }),
  });
  const res = await handleCreateCheckout({
    request: req,
    env: { DB: {}, STRIPE_SECRET_KEY: 'sk_test_mock_key_123456' },
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.code, 'external_purism_hardware');
  assert.equal(data.campaignUrl, 'https://puri.sm/products/librem-16/');
});

test('community campaign planner computes accurate projections toward full 2,500-order goal', () => {
  const planRemaining = computeCommunityPlan(2275);
  assert.equal(planRemaining.orders, 2275);
  assert.equal(planRemaining.directContributionUsd, 3637725);
  assert.equal(planRemaining.shareOfPurismGoalPct, 91.0);
  assert.equal(planRemaining.combinedOrders, 2500);
  assert.equal(planRemaining.combinedFundedPct, 100.0);
  assert.equal(planRemaining.dailyCommunityTarget, 48.4);

  const clampedLow = computeCommunityPlan(10);
  assert.equal(clampedLow.orders, 100);
  assert.equal(clampedLow.directContributionUsd, 159900);

  const clampedHigh = computeCommunityPlan(5000);
  assert.equal(clampedHigh.orders, 2500);
  assert.equal(clampedHigh.directContributionUsd, 3997500);
});

test('retail checkout explicitly rejects external_crowdfunding payloads', async () => {
  assert.equal(isExternalCrowdfundingPayload({ type: 'external_crowdfunding' }), true);
  assert.equal(isExternalCrowdfundingPayload({ build: { main: 'purism-librem-5-v2' } }), true);
  assert.equal(isExternalCrowdfundingPayload({ build: { main: 'terminal' } }), false);

  const req = new Request('https://shop.steadwell.solutions/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'external_crowdfunding',
      product: EXTERNAL_CROWDFUNDING_LISTING.id,
    }),
  });
  const res = await handleCreateCheckout({
    request: req,
    env: { DB: {}, STRIPE_SECRET_KEY: 'sk_test_mock_key_123456' },
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.code, 'external_crowdfunding');
  assert.equal(data.campaignUrl, PURISM_CAMPAIGN_URL);
});

test('non-custodial Hearts for Freedom pledge API requires Purism disclosure and tracks counts toward full 2,275 remaining goal', async () => {
  const db = createMockPledgeDb();
  const env = { DB: db };

  // Reject without acknowledgment
  const badReq = new Request('https://shop.steadwell.solutions/api/private/pledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ handle: 'tank', units: 1, purismAcknowledged: false }),
  });
  const badRes = await handleCreateFreedomPledge({ request: badReq, env });
  assert.equal(badRes.status, 400);

  // Accept valid non-custodial pledge
  const okReq = new Request('https://shop.steadwell.solutions/api/private/pledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      handle: '@tank',
      email: 'tank@example.com',
      units: 2,
      status: 'ordered_on_purism',
      purismAcknowledged: true,
    }),
  });
  const okRes = await handleCreateFreedomPledge({ request: okReq, env });
  assert.equal(okRes.status, 201);
  const created = await okRes.json();
  assert.equal(created.ok, true);
  assert.equal(created.nonCustodial, true);
  assert.equal(created.community.supportersCount, 1);
  assert.equal(created.community.totalUnitsPledged, 2);
  assert.equal(created.community.orderedOnPurismUnits, 2);

  // GET returns summary & Purism snapshot
  const getRes = await handleGetFreedomPledge({ env });
  assert.equal(getRes.status, 200);
  const summary = await getRes.json();
  assert.equal(summary.community.totalUnitsPledged, 2);
  assert.equal(summary.purismSnapshot.currentOrders, CAMPAIGN_SNAPSHOT.currentOrders);
  assert.equal(summary.listing.type, 'external_crowdfunding');
});

test('vanity route redirects /private, /purism, and /freedom cleanly to hash routes', async () => {
  for (const [slug, expectedHash] of [
    ['private', '#private'],
    ['purism', '#private/purism'],
    ['freedom', '#private/freedom'],
  ]) {
    const res = await handleVanityReferral({
      request: new Request(`https://shop.steadwell.solutions/${slug}`),
      params: { handle: slug },
      env: {},
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), `https://shop.steadwell.solutions/${expectedHash}`);
  }
});
