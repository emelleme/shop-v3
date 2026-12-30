import { products, restore, estimate, purposes, buildOpticalAgentPayload, accessPlanInfo } from '../../dist/model.mjs';
import {
  catalog as robotCatalog,
  clean as cleanRobot,
  quote as quoteRobot,
  isRp1,
  lookup as lookupRobot,
  tasks as robotTasks,
  configuredDof,
  DEPOSIT_PER_UNIT_USD,
} from '../../dist/robot-model.mjs';
import { TRAINING_TAX_CODE, defaultTrainingPackage } from './training.mjs';
import { EXTERNAL_CROWDFUNDING_LISTING, PURISM_HARDWARE_CATALOG } from '../../dist/private-model.mjs';

export const externalCrowdfundingCatalog = Object.freeze({
  [EXTERNAL_CROWDFUNDING_LISTING.id]: EXTERNAL_CROWDFUNDING_LISTING,
});

export const externalPurismHardwareCatalog = Object.freeze(
  Object.fromEntries(PURISM_HARDWARE_CATALOG.map((item) => [item.id, item]))
);

export const DEFAULT_TAX_CODE = 'txcd_10000000';
export const DEFAULT_SAAS_TAX_CODE = 'txcd_10103001';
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
    name: 'Steadwell Sound Pocket',
    stripeProductId: 'prod_Vs5EJ82FrdHthN',
    // Quote the current shop price against the existing Stripe product.
    stripePriceId: null,
    forceDynamicPrice: true,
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
  access: {
    sku: 'steadwell-access',
    name: 'Steadwell Access · Private Cloud',
    stripeProductId: null,
    stripePriceId: null,
    shippable: false,
    recurring: true,
    taxCode: DEFAULT_SAAS_TAX_CODE,
  },
  duck: {
    sku: 'quack',
    name: 'QUACK',
    stripeProductId: null,
    stripePriceId: null,
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  rp1: {
    sku: 'roboparty-rp1',
    name: 'Roboto 01 · RP1 Humanoid',
    stripeProductId: null,
    stripePriceId: null,
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
  'rp1-pro': {
    sku: 'roboparty-rp1-pro',
    name: 'Roboto 01 · RP1 Pro Humanoid',
    stripeProductId: null,
    stripePriceId: null,
    shippable: true,
    taxCode: DEFAULT_TAX_CODE,
  },
};

function hasLivePrice(meta) {
  return Boolean(meta?.stripePriceId || (meta?.forceDynamicPrice && meta.stripeProductId));
}

// Builds the Steadwell Academy training line item from the DB-authoritative package
// snapshot (or published defaults when no database is attached).
function resolveTrainingItem(trainingId, opts = {}) {
  if (!trainingId) return null;
  const pkg = opts?.trainingPackage || defaultTrainingPackage(trainingId);
  if (!pkg || pkg.id !== trainingId || typeof pkg.priceCents !== 'number' || pkg.priceCents <= 0) {
    throw new Error('The selected Steadwell Academy training package is not available. Choose another package or remove it.');
  }
  return {
    snapshot: { id: pkg.id, name: pkg.name, priceCents: pkg.priceCents },
    item: {
      key: 'training',
      sku: pkg.sku || `steadwell-training-${pkg.id}`,
      name: `Steadwell Academy · ${pkg.name} Training`,
      category: 'Steadwell Academy Training',
      unitAmountCents: pkg.priceCents,
      quantity: 1,
      shippable: false,
      forceDynamicPrice: true,
      stripeProductId: null,
      stripePriceId: null,
      taxCode: opts?.trainingTaxCode || TRAINING_TAX_CODE,
    },
  };
}

export function resolveOrderFromBuild(rawBuild, stripeMode = 'live', taxCodeOverride = null, opts = {}) {
  if (!rawBuild || typeof rawBuild !== 'object') {
    throw new Error('Invalid build payload.');
  }
  const build = restore(rawBuild);
  const quote = estimate(build);

  const items = [];
  const laterItems = [...quote.later.map((r) => ({ key: r.key, name: r.name, sku: products[r.key]?.sku || null }))];
  let hasShippable = false;
  let hasRecurring = false;
  let accessSubscription = null;
  let trainingPackage = null;

  for (const row of quote.priced) {
    if (row.key === 'training') {
      const training = resolveTrainingItem(build.training, opts);
      if (!training) continue;
      trainingPackage = training.snapshot;
      items.push(training.item);
      continue;
    }
    if (row.key === 'access') {
      const plan = accessPlanInfo(build.accessPlan);
      hasRecurring = true;
      accessSubscription = {
        planId: plan.id,
        interval: plan.interval,
        priceCents: plan.priceCents,
        shortLabel: plan.shortLabel,
        label: plan.label,
      };
      items.push({
        key: 'access',
        sku: `steadwell-access-${plan.id}`,
        name: `Steadwell Access · Private Cloud (${plan.id === 'yearly' ? 'Annual' : 'Monthly'})`,
        category: 'Private cloud',
        unitAmountCents: plan.priceCents,
        quantity: 1,
        shippable: false,
        recurring: { interval: plan.interval },
        planId: plan.id,
        forceDynamicPrice: true,
        stripeProductId: null,
        stripePriceId: null,
        taxCode: taxCodeOverride || DEFAULT_SAAS_TAX_CODE,
      });
      continue;
    }
    if (row.key === 'sight-lens') {
      const lens = quote.sightLens;
      if (!lens?.configured || lens.totalCents <= 0) continue;
      hasShippable = true;
      items.push({
        key: 'sight-lens',
        sku: 'steadwell-sight-lens',
        name: `Steadwell Sight Custom Lenses (${lens.shortSummary})`.slice(0, 240),
        category: 'Optical lenses',
        unitAmountCents: lens.totalCents,
        quantity: 1,
        shippable: true,
        forceDynamicPrice: true,
        stripeProductId: null,
        stripePriceId: null,
        taxCode: taxCodeOverride || DEFAULT_TAX_CODE,
      });
      continue;
    }
    const product = products[row.key];
    const meta = stripeCatalog[row.key];
    if (!product || !meta || typeof product.price !== 'number' || product.price <= 0) {
      laterItems.push({ key: row.key, name: row.name, sku: product?.sku || null });
      continue;
    }
    if (stripeMode === 'live' && !hasLivePrice(meta)) {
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
      forceDynamicPrice: Boolean(meta.forceDynamicPrice),
      taxCode: taxCodeOverride || meta.taxCode || DEFAULT_TAX_CODE,
    });
  }

  const subtotalCents = items.reduce((sum, item) => sum + item.unitAmountCents * item.quantity, 0);
  const purposeLabel = build.purpose && Object.hasOwn(purposes, build.purpose) ? purposes[build.purpose].name : '';
  const opticalAgentOrder = buildOpticalAgentPayload(build.sightLens);
  const persistedBuild = {
    ...build,
    ...(opticalAgentOrder ? { opticalAgentOrder } : {}),
    ...(accessSubscription ? { accessSubscription } : {}),
    ...(trainingPackage ? { trainingPackage } : {}),
  };

  return {
    checkoutMode: hasRecurring ? 'subscription' : 'payment',
    accessPlan: accessSubscription?.planId || null,
    accessSubscription,
    training: trainingPackage,
    build: persistedBuild,
    items,
    laterItems,
    hasShippable,
    subtotalCents,
    purpose: build.purpose || '',
    purposeLabel,
    purposeNote: build.note || '',
    sightLensSummary: quote.sightLens?.configured ? quote.sightLens.shortSummary : '',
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
      purchasable: typeof product.price === 'number' && product.price > 0 && hasLivePrice(meta),
      shippable: Boolean(meta?.shippable),
    };
  }
  return out;
}

export function roboticsCatalogSnapshot() {
  const out = {};
  for (const model of robotCatalog) {
    if (!model.forSale) continue;
    out[model.id] = {
      sku: model.sku,
      name: model.name,
      basePriceCents: model.base * 100,
      depositPerUnitCents: DEPOSIT_PER_UNIT_USD * 100,
      purchasable: true,
      shippable: true,
    };
  }
  return out;
}

export function externalCrowdfundingSnapshot() {
  const out = {};
  for (const [id, listing] of Object.entries(externalCrowdfundingCatalog)) {
    out[id] = { ...listing };
  }
  return out;
}

export function externalPurismHardwareSnapshot() {
  const out = {};
  for (const [id, item] of Object.entries(externalPurismHardwareCatalog)) {
    out[id] = {
      id: item.id,
      sku: item.sku,
      name: item.name,
      category: item.category,
      steadwellRole: item.steadwellRole,
      type: item.listingType,
      manufacturer: 'Purism',
      priceUsd: item.priceUsd,
      priceLabel: item.priceLabel,
      checkout: item.checkout,
      deliveryGuaranteed: item.deliveryGuaranteed,
      refundable: item.refundable,
      ambassadorCommission: item.ambassadorCommission,
      partnershipStatus: item.partnershipStatus,
      purismUrl: item.purismUrl,
    };
  }
  return out;
}

// Stripe Checkout single-session USD ceiling ($999,999.99)
const STRIPE_MAX_CHECKOUT_CENTS = 99_999_999;

export function summarizeRobotConfig(robot, q) {
  const dof = configuredDof(robot);
  const headLabel = robot.head === 'screen' ? '2-DoF OLED Screen Head' : robot.head === 'perception' ? '2-DoF Perception Head' : '0-DoF Simple Head';
  const handLabel = robot.hands === 'rphand' ? '5-Finger RP Hands' : robot.hands === 'gripper' ? 'Parallel Force Grippers' : 'Sculpted Impact Hands';
  const mix = q.qty > 1
    ? `${q.qty} units (${[q.rp1Count ? `${q.rp1Count}x RP1` : '', q.proCount ? `${q.proCount}x RP1 Pro` : ''].filter(Boolean).join(' + ')})`
    : lookupRobot(robot.id).shortName;
  return `${mix} · ${dof.bodyDof}${dof.handDof ? '+' + dof.handDof : ''} DoF · ${robot.paint}/${robot.trim}${robot.callsign ? ` "${robot.callsign}"` : ''} · ${headLabel} · ${handLabel}`;
}

export function resolveRoboticsOrderFromBuild(rawRobotBuild, paymentPlan = 'deposit', stripeMode = 'live', taxCodeOverride = null, opts = {}) {
  if (!rawRobotBuild || typeof rawRobotBuild !== 'object') {
    throw new Error('Invalid robotics build payload.');
  }
  const robot = cleanRobot(rawRobotBuild);
  if (!robot || !isRp1(robot)) {
    throw new Error('Only RoboParty RP1 and RP1 Pro configurations are eligible for live checkout.');
  }
  const model = lookupRobot(robot.id);
  const q = quoteRobot(robot);
  if (!q || typeof q.total !== 'number' || q.total <= 0) {
    throw new Error('Unable to compute configuration total.');
  }
  const plan = paymentPlan === 'full' ? 'full' : 'deposit';
  const configuredTotalCents = Math.round(q.total * 100);
  const depositTotalCents = Math.round(q.depositTotal * 100);
  const chargeCents = plan === 'deposit' ? depositTotalCents : configuredTotalCents;

  if (chargeCents > STRIPE_MAX_CHECKOUT_CENTS) {
    throw new Error('Orders above $999,999 exceed card/session limits. Select Build Slot Deposit or request a Wire / PO Invoice.');
  }

  const summary = summarizeRobotConfig(robot, q);
  const effectiveTaxCode = taxCodeOverride || DEFAULT_TAX_CODE;
  const itemName = plan === 'deposit'
    ? `${model.name} — Q1 2027 Build Slot Deposit (${summary})`
    : `${model.name} — Turnkey Custom Build (${summary})`;

  const unitAmountCents = plan === 'deposit'
    ? DEPOSIT_PER_UNIT_USD * 100
    : chargeCents;
  const quantity = plan === 'deposit' ? q.qty : 1;

  const items = [
    {
      key: robot.id,
      sku: model.sku,
      name: itemName.slice(0, 240),
      category: plan === 'deposit' ? 'Production Deposit' : 'Turnkey Humanoid',
      unitAmountCents,
      quantity,
      shippable: true,
      forceDynamicPrice: true,
      stripeProductId: null,
      stripePriceId: null,
      taxCode: effectiveTaxCode,
    },
  ];

  // Optional Steadwell Academy training add-on (one package per order, charged with today's payment).
  const training = robot.training ? resolveTrainingItem(robot.training, opts) : null;
  const trainingPackage = training?.snapshot || null;
  if (training) items.push(training.item);
  const trainingCents = trainingPackage ? trainingPackage.priceCents : 0;

  const balanceDueCents = Math.max(0, configuredTotalCents - chargeCents);
  const laterItems = balanceDueCents > 0
    ? [{
        key: `${robot.id}-balance`,
        sku: `${model.sku}-balance`,
        name: `Remaining turnkey balance due prior to crated US dispatch ($${(balanceDueCents / 100).toLocaleString('en-US')})`,
        amountCents: balanceDueCents,
      }]
    : [];

  const taskRow = robotTasks.find((t) => t[0] === robot.task);
  const purposeLabel = taskRow ? taskRow[1] : '';

  const customShippingOption = {
    displayName: q.qty > 1
      ? `Consolidated Crated US Delivery (${q.qty}-unit single customs & freight booking)`
      : 'Turnkey Crated US Delivery & 48-hr Burn-In Calibration',
    amountCents: 0,
    minBusinessDays: 30,
    maxBusinessDays: 60,
  };

  return {
    kind: 'robotics',
    checkoutMode: 'payment',
    paymentPlan: plan,
    stripeMode,
    training: trainingPackage,
    build: {
      kind: 'robotics',
      paymentPlan: plan,
      configuredTotalCents,
      depositTotalCents,
      balanceDueCents,
      tierPercent: q.tierPercent,
      fleetDiscountCents: Math.round((q.discount || 0) * 100),
      robot,
      lines: q.lines,
      ...(trainingPackage ? { trainingPackage } : {}),
    },
    items,
    laterItems,
    hasShippable: true,
    customShippingOption,
    returnHash: '#robotics',
    subtotalCents: chargeCents + trainingCents,
    configuredTotalCents,
    balanceDueCents,
    purpose: robot.task || '',
    purposeLabel,
    purposeNote: robot.purpose || '',
  };
}
