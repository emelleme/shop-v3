// Centralized, versioned Steadwell Commission Registry.
// Single source of truth for checkout attribution, /start, /ambassador, /admin,
// /legal/commissions, and ambassador onboarding emails.

import { stripeModeFromKey } from './stripe.mjs';

export const PROGRAM_ID = 'steadwell-ambassador';
export const COMMISSION_SCHEDULE_VERSION = 'commissions-2026-12-v1';
export const AMBASSADOR_AGREEMENT_VERSION = 'ambassador-v0.1-draft';
export const DISCLOSURE_POLICY_VERSION = 'disclosure-v0.1-draft';

export const PROMO_START_ISO = '2026-12-26T05:00:00Z'; // Dec 26, 2026 00:00:00 ET
export const PROMO_END_ISO = '2027-01-01T05:00:00Z';   // Dec 31, 2026 11:59:59 PM ET
export const PROMO_START_MS = Date.parse(PROMO_START_ISO);
export const PROMO_END_MS = Date.parse(PROMO_END_ISO);

export const AGREEMENT_VERSIONS = Object.freeze({
  programId: PROGRAM_ID,
  agreementVersion: AMBASSADOR_AGREEMENT_VERSION,
  commissionScheduleVersion: COMMISSION_SCHEDULE_VERSION,
  disclosurePolicyVersion: DISCLOSURE_POLICY_VERSION,
});

// Authoritative SKU schedule. Rates are in basis points (2500 = 25%, 2000 = 20%, 1000 = 10%).
export const COMMISSION_REGISTRY_SKUS = Object.freeze([
  {
    sku: 'cora-th-01',
    name: 'CoRA TH-01 AI Tablet',
    category: 'hardware',
    tier: 'retail',
    priceCents: 49900,
    priceLabel: '$499',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Full-price orders through Dec 31, 2026 ET.',
  },
  {
    sku: 'steadwell-sound',
    name: 'Steadwell Sound Pocket',
    category: 'hardware',
    tier: 'retail',
    priceCents: 24900,
    priceLabel: '$249',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Screenless wearable audio capture · full-price orders.',
  },
  {
    sku: 'steadwell-access',
    name: 'Steadwell Access · Private Cloud',
    category: 'subscription',
    tier: 'retail',
    priceCents: 6999,
    priceLabel: '$6.99/mo or $69.99/yr',
    defaultRateBps: 2500,
    excluded: false,
    termMonths: 12,
    notes: 'Initial invoice + recurring renewals for the first 12 months.',
  },
  {
    sku: 'steadwell-mic',
    name: 'Steadwell Bluetooth Mic',
    category: 'accessory',
    tier: 'retail',
    priceCents: 3500,
    priceLabel: '$35',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Approved accessory · clip-on ENC wireless mic.',
  },
  {
    sku: 'steadwell-pocket',
    name: 'Steadwell Pocket',
    category: 'accessory',
    tier: 'retail',
    priceCents: 49900,
    priceLabel: '$499',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Approved accessory · translation handset.',
  },
  {
    sku: 'model-pack-creator',
    name: 'Creator Pack',
    category: 'accessory',
    tier: 'retail',
    priceCents: 29900,
    priceLabel: '$299',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Approved software pack for VITA / Foundry.',
  },
  {
    sku: 'quack',
    name: 'QUACK Biped Robot',
    category: 'accessory',
    tier: 'retail',
    priceCents: null,
    priceLabel: 'Coming soon',
    defaultRateBps: 2500,
    excluded: false,
    notes: 'Eligible once live pricing opens.',
  },
  {
    sku: 'vita-edge',
    name: 'VITA Edge · Workshop Workstation',
    category: 'workstation',
    tier: 'workshop_studio',
    priceCents: 249900,
    priceLabel: '$2,499',
    defaultRateBps: 2000,
    excluded: false,
    notes: 'Workshop / private desktop workstation · 20% live rate.',
  },
  {
    sku: 'vita-studio',
    name: 'VITA Studio · Creative Workstation',
    category: 'workstation',
    tier: 'workshop_studio',
    priceCents: 419900,
    priceLabel: '$4,199',
    defaultRateBps: 2000,
    excluded: false,
    notes: 'Creative desktop workstation · 20% live rate.',
  },
  {
    sku: 'foundry-gx1',
    name: 'Foundry GX1 · AI Compute Node',
    category: 'workstation',
    tier: 'workshop_studio',
    priceCents: 429900,
    priceLabel: '$4,299',
    defaultRateBps: 2000,
    excluded: false,
    notes: 'Dedicated NVIDIA GB10 workstation node · 20% live rate.',
  },
  {
    sku: 'roboparty-rp1',
    name: 'Roboto 01 · RP1 Humanoid',
    category: 'robotics',
    tier: 'robotics',
    priceCents: 4500000,
    depositCents: 250000,
    priceLabel: '$45,000 ($2,500 slot deposit)',
    defaultRateBps: 1000,
    excluded: false,
    notes: '10% live on Stripe slot deposits and full turnkey orders.',
  },
  {
    sku: 'roboparty-rp1-pro',
    name: 'Roboto 01 · RP1 Pro Humanoid',
    category: 'robotics',
    tier: 'robotics',
    priceCents: 5500000,
    depositCents: 250000,
    priceLabel: '$55,000 ($2,500 slot deposit)',
    defaultRateBps: 1000,
    excluded: false,
    notes: '10% live on Stripe slot deposits and full turnkey orders.',
  },
  {
    sku: 'steadwell-sight',
    name: 'Steadwell Sight: Halo Edition',
    category: 'excluded',
    tier: 'excluded',
    priceCents: 49900,
    priceLabel: '$499',
    defaultRateBps: 0,
    excluded: true,
    notes: 'Excluded (0%) due to low optical hardware margins.',
  },
  {
    sku: 'steadwell-sight-lens',
    name: 'Steadwell Sight Custom Cut Halo Lenses',
    category: 'excluded',
    tier: 'excluded',
    priceCents: null,
    priceLabel: 'From $29',
    defaultRateBps: 0,
    excluded: true,
    notes: 'Excluded (0%) custom optical lab fulfillment.',
  },
  {
    sku: 'purism-librem-5-v2',
    name: 'Purism Librem 5 v2 (External Crowdfunding)',
    category: 'external_crowdfunding',
    tier: 'excluded',
    priceCents: 159900,
    priceLabel: '$1,599 (external on puri.sm)',
    defaultRateBps: 0,
    excluded: true,
    notes: 'Excluded (0%) — external Purism crowdfunding campaign; no Steadwell checkout or commission.',
  },
  ...[
    ['purism-liberty-phone', 'Purism Liberty Phone', 199900, 'From $1,999 (external on puri.sm)'],
    ['purism-librem-5', 'Purism Librem 5 (Gen 1)', 69900, 'From $699 (external on puri.sm)'],
    ['purism-librem-16', 'Purism Librem 16 Laptop', 289900, 'From $2,899 (external on puri.sm)'],
    ['purism-librem-14', 'Purism Librem 14 Laptop', 137000, 'From $1,370 (external on puri.sm)'],
    ['purism-librem-11', 'Purism Librem 11 Tablet', null, 'PureOS 2-in-1 (external on puri.sm)'],
    ['purism-librem-mini', 'Purism Librem Mini PC', 69900, 'From $699 (external on puri.sm)'],
    ['purism-librem-server', 'Purism Librem Server 1U', 269900, 'From $2,699 (external on puri.sm)'],
    ['purism-librem-key', 'Purism Librem Key USB Token', 5900, 'From $59 (external on puri.sm)'],
  ].map(([sku, name, priceCents, priceLabel]) => ({
    sku,
    name: `${name} (External Purism Hardware)`,
    category: 'external_purism_hardware',
    tier: 'excluded',
    priceCents,
    priceLabel,
    defaultRateBps: 0,
    excluded: true,
    notes: 'Excluded (0%) — external Purism listing while partnership is proposed; no Steadwell checkout or commission.',
  })),
]);

export const PERMANENTLY_EXCLUDED_SKUS = new Set(
  COMMISSION_REGISTRY_SKUS.filter((entry) => entry.excluded).map((entry) => entry.sku)
);

export const DEFAULT_APPROVED_SKUS = COMMISSION_REGISTRY_SKUS
  .filter((entry) => !entry.excluded)
  .map((entry) => entry.sku);

export function canonicalRegistrySku(sku) {
  if (sku === 'steadwell-access-monthly' || sku === 'steadwell-access-yearly') {
    return 'steadwell-access';
  }
  return sku;
}

function validRateBps(value, fallback) {
  const n = value == null || value === '' ? fallback : Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 3500 ? n : 0;
}

export function resolveCommissionRegistry(env, nowMs = Date.now()) {
  const rawApproved = env?.AMBASSADOR_APPROVED_SKUS;
  const approvedList =
    rawApproved != null && String(rawApproved).trim() !== ''
      ? String(rawApproved).split(',').map((s) => canonicalRegistrySku(s.trim())).filter(Boolean)
      : DEFAULT_APPROVED_SKUS;
  const approved = new Set(approvedList.filter((sku) => !PERMANENTLY_EXCLUDED_SKUS.has(sku)));

  const promoRateBps = validRateBps(env?.AMBASSADOR_PROMO_RATE_BPS, 2500);
  const workshopRateBps = validRateBps(env?.AMBASSADOR_WORKSHOP_RATE_BPS, 2000);
  const roboticsRateBps = validRateBps(env?.AMBASSADOR_ROBOTICS_RATE_BPS, 1000);
  const standardRateBps = validRateBps(env?.AMBASSADOR_STANDARD_RATE_BPS, 0);
  const sightRateBps = validRateBps(env?.AMBASSADOR_SIGHT_RATE_BPS, 0);

  const promo = nowMs >= PROMO_START_MS && nowMs < PROMO_END_MS;
  const postPromo = nowMs >= PROMO_END_MS;

  const rateForTier = (entry) => {
    if (entry.excluded) return 0;
    if (!approved.has(entry.sku)) return 0;
    if (!promo && !postPromo) return 0;
    if (entry.tier === 'workshop_studio') {
      return promo ? workshopRateBps : validRateBps(env?.AMBASSADOR_WORKSHOP_STANDARD_RATE_BPS, Math.min(workshopRateBps, standardRateBps));
    }
    if (entry.tier === 'robotics') {
      return promo ? roboticsRateBps : validRateBps(env?.AMBASSADOR_ROBOTICS_STANDARD_RATE_BPS, Math.min(roboticsRateBps, standardRateBps));
    }
    const base = promo ? promoRateBps : standardRateBps;
    return entry.sku === 'steadwell-sight' ? Math.min(sightRateBps, base) : base;
  };

  const entries = COMMISSION_REGISTRY_SKUS.map((entry) => {
    const rateBps = rateForTier(entry);
    return {
      ...entry,
      rateBps,
      ratePercent: rateBps / 100,
      status: entry.excluded ? 'excluded' : rateBps > 0 ? 'live' : 'paused',
    };
  });

  const eligibleProducts = entries
    .filter((entry) => !entry.excluded && entry.rateBps > 0)
    .map((entry) => ({
      sku: entry.sku,
      name: entry.name,
      category: entry.category,
      tier: entry.tier,
      priceCents: entry.priceCents,
      depositCents: entry.depositCents || null,
      priceLabel: entry.priceLabel,
      rateBps: entry.rateBps,
      ratePercent: entry.ratePercent,
      termMonths: entry.termMonths || null,
      notes: entry.notes,
    }));

  const excludedProducts = [
    ...entries
      .filter((entry) => entry.excluded || entry.rateBps === 0)
      .map((entry) => ({
        sku: entry.sku,
        name: entry.name,
        rateBps: 0,
        ratePercent: 0,
        notes: entry.notes,
      })),
    {
      sku: 'ambassador-recruitment',
      name: 'Ambassador Recruitment',
      rateBps: 0,
      ratePercent: 0,
      notes: 'Excluded (0%) — Steadwell rewards direct product sales only, never recruitment.',
    },
  ];

  const baseRateBps = promo ? promoRateBps : postPromo ? standardRateBps : 0;
  const liveWorkshopRateBps = entries.find((e) => e.tier === 'workshop_studio')?.rateBps || 0;
  const liveRoboticsRateBps = entries.find((e) => e.tier === 'robotics')?.rateBps || 0;

  const enabled =
    env?.AMBASSADOR_PROGRAM_ENABLED === 'true' &&
    stripeModeFromKey(env?.STRIPE_SECRET_KEY) === 'live' &&
    eligibleProducts.length > 0;

  return {
    scheduleVersion: COMMISSION_SCHEDULE_VERSION,
    agreements: AGREEMENT_VERSIONS,
    enabled,
    promo,
    rateBps: enabled ? baseRateBps : 0,
    promoRateBps,
    workshopRateBps: enabled ? liveWorkshopRateBps : 0,
    roboticsRateBps: enabled ? liveRoboticsRateBps : 0,
    standardRateBps,
    promoStartsAt: PROMO_START_ISO,
    promoEndsAt: PROMO_END_ISO,
    entries,
    eligibleProducts,
    excludedProducts,
    tiers: [
      {
        id: 'retail',
        label: 'Retail Steadwellian Hardware, Accessories & Access',
        rateBps: enabled ? baseRateBps : 0,
        ratePercent: (enabled ? baseRateBps : 0) / 100,
        status: enabled && baseRateBps > 0 ? 'live' : 'paused',
        summary: 'CoRA TH-01, Steadwell Sound Pocket, Steadwell Access (first 12 months), Bluetooth Mic, Pocket, Creator Pack.',
      },
      {
        id: 'workshop_studio',
        label: 'Workshop & Studio Workstations',
        rateBps: enabled ? liveWorkshopRateBps : 0,
        ratePercent: (enabled ? liveWorkshopRateBps : 0) / 100,
        status: enabled && liveWorkshopRateBps > 0 ? 'live' : 'paused',
        summary: 'VITA Edge ($2,499), VITA Studio ($4,199), and Foundry GX1 ($4,299).',
      },
      {
        id: 'robotics',
        label: 'Steadwell Robotics (RP1 & RP1 Pro)',
        rateBps: enabled ? liveRoboticsRateBps : 0,
        ratePercent: (enabled ? liveRoboticsRateBps : 0) / 100,
        status: enabled && liveRoboticsRateBps > 0 ? 'live' : 'paused',
        summary: 'Roboto 01 RP1 ($45,000) and RP1 Pro ($55,000) — live on both $2,500 slot deposits and full turnkey Stripe orders.',
      },
      {
        id: 'excluded',
        label: 'Excluded Categories (0%)',
        rateBps: 0,
        ratePercent: 0,
        status: 'excluded',
        summary: 'Steadwell Sight & custom lenses, promo-discounted orders, self-referrals, tax, shipping, and recruitment.',
      },
    ],
    accessTermMonths: 12,
    payoutRail: 'heartbadge_draw',
    immediateAfterPayment: true,
  };
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function buildAmbassadorAgreementCommitment({
  memberRef,
  agreementVersion = AMBASSADOR_AGREEMENT_VERSION,
  commissionScheduleVersion = COMMISSION_SCHEDULE_VERSION,
  disclosurePolicyVersion = DISCLOSURE_POLICY_VERSION,
}) {
  const canonical = JSON.stringify({
    programId: PROGRAM_ID,
    agreementVersion,
    commissionScheduleVersion,
    disclosurePolicyVersion,
    legalRoutes: ['/legal/ambassador/', '/legal/commissions/', '/legal/transparency/', '/legal/credentials/'],
    operator: 'Emelle Me, LLC d/b/a Steadwell Solutions',
  });
  const agreementHash = `sha256:${await sha256Hex(canonical)}`;
  const credDigest = await sha256Hex(`${PROGRAM_ID}:${memberRef}`);
  const credentialId = `SW-AMB-${credDigest.slice(0, 12).toUpperCase()}`;
  return {
    programId: PROGRAM_ID,
    agreementVersion,
    commissionScheduleVersion,
    disclosurePolicyVersion,
    agreementHash,
    credentialId,
  };
}
