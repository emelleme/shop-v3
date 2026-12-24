import { products, restore, estimate, purposes } from '../../dist/model.mjs';

export const DEFAULT_TAX_CODE = 'txcd_10000000';
export const DEFAULT_FREE_SHIPPING_UNTIL = '2026-12-31T23:59:59-05:00';

// Authoritative server-side Stripe mapping (Emelle Me, LLC live account).
// Test mode automatically uses price_data built from these same cent amounts
// so sk_test_... keys can verify end-to-end checkout without recreating products.
export const stripeCatalog = {
  terminal: {
    sku: 'cora-th-01',
    name: 'CoRA TH-01 AI Tablet',
    stripeProductId: 'prod_VYWOVhZ1YCv43b',
    stripePriceId: 'price_1UXPLiEXI0uHuSUFTXGXNtsz',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  sight: {
    sku: 'steadwell-sight',
    name: 'Steadwell Sight: Halo Edition',
    stripeProductId: 'prod_VZNnkqH2nahySd',
    stripePriceId: 'price_1UYF1vEXI0uHuSUFAifG5QmY',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  sound: {
    sku: 'steadwell-sound',
    name: 'Steadwell Sound',
    stripeProductId: 'prod_Vs5EJ82FrdHthN',
    stripePriceId: 'price_1UqL3kEXI0uHuSUFxiXJnMDp',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  edge: {
    sku: 'vita-edge',
    name: 'VITA Edge',
    stripeProductId: 'prod_Vs4LZvrsKRSEuQ',
    stripePriceId: 'price_1UqKCSEXI0uHuSUFoPMJZOLX',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  studio: {
    sku: 'vita-studio',
    name: 'VITA Studio',
    stripeProductId: 'prod_Vs4LbFwWRdD87f',
    stripePriceId: 'price_1UqKCTEXI0uHuSUFhUXIURyz',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  foundry: {
    sku: 'foundry-gx1',
    name: 'Foundry GX1',
    stripeProductId: 'prod_Vs4LwwgkTGh8qJ',
    stripePriceId: 'price_1UqKCTEXI0uHuSUFICtyHBAN',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  pocket: {
    sku: 'steadwell-pocket',
    name: 'Steadwell Pocket',
    stripeProductId: 'prod_Vs4L1yOKPCjox6',
    stripePriceId: 'price_1UqKCUEXI0uHuSUFDjUTu6mV',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  mic: {
    sku: 'steadwell-mic',
    name: 'Steadwell Bluetooth Mic',
    stripeProductId: 'prod_Vs5IlxSeundm1y',
    stripePriceId: 'price_1UqL7XEXI0uHuSUFme8ujOHA',
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  creator: {
    sku: 'model-pack-creator',
    name: 'Creator Pack',
    stripeProductId: 'prod_Vs4LcTplv4w0y7',
    stripePriceId: 'price_1UqKCUEXI0uHuSUFb99ZsNX9',
    shippable: false,
    taxCode: DEFAULT_TAX_CODE,
  },
  duck: {
    sku: 'quack',
    name: 'QUACK',
    stripeProductId: null,
    stripePriceId: null,
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
};

export function resolveOrderFromBuild(rawBuild, stripeMode = 'live', taxCodeOverride = null) {
  if (!rawBuild || typeof rawBuild !== 'object') {
    throw new Error('Invalid build payload.');
  }
  const build = restore(rawBuild);
  const quote = estimate(build);

  const items = [];
  const laterItems = [...quote.later.map((r) => ({ key: r.key, name: r.name, sku: products[r.key]?.sku || null }))];
  let hasShippable = false;

  for (const row of quote.priced) {
    const product = products[row.key];
    const meta = stripeCatalog[row.key];
    if (!product || !meta || typeof product.price !== 'number' || product.price <= 0) {
      laterItems.push({ key: row.key, name: row.name, sku: product?.sku || null });
      continue;
    }
    if (stripeMode === 'live' && !meta.stripePriceId) {
      laterItems.push({ key: row.key, name: meta.name, sku: meta.sku });
      continue;
    }
    if (meta.shippable) hasShippable = true;
    items.push({
      key: row.key,
      sku: meta.sku,
      name: meta.name,
      category: row.category,
      unitAmountCents: product.price,
      quantity: 1,
      shippable: meta.shippable,
      stripeProductId: meta.stripeProductId,
      stripePriceId: meta.stripePriceId,
      taxCode: taxCodeOverride || meta.taxCode || DEFAULT_TAX_CODE,
    });
  }

  const subtotalCents = items.reduce((sum, item) => sum + item.unitAmountCents * item.quantity, 0);
  const purposeLabel = build.purpose && Object.hasOwn(purposes, build.purpose) ? purposes[build.purpose].name : '';

  return {
    build,
    items,
    laterItems,
    hasShippable,
    subtotalCents,
    purpose: build.purpose || '',
    purposeLabel,
    purposeNote: build.note || '',
  };
}

export function publicCatalogSnapshot() {
  const out = {};
  for (const [key, product] of Object.entries(products)) {
    const meta = stripeCatalog[key];
    out[key] = {
      sku: product.sku,
      name: meta?.name || product.name,
      priceCents: product.price,
      purchasable: Boolean(typeof product.price === 'number' && product.price > 0 && meta?.stripePriceId),
      shippable: Boolean(meta?.shippable),
    };
  }
  return out;
}
