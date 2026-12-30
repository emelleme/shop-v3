// Shared authoritative data & calculators for Steadwell Private™ & Librem 5 v2 × 100 Hearts for Freedom.
// Used by both the storefront UI (dist/private.mjs) and Cloudflare Pages Functions (catalog, checkout, pledge API).

export const PURISM_CAMPAIGN_URL = 'https://puri.sm/librem-5-v2-crowdfunding-campaign/';

// Separate product type so checkout, fulfillment, commission registry, and refund logic
// never treat external Purism crowdfunding contributions as normal Steadwell retail sales.
export const EXTERNAL_CROWDFUNDING_LISTING = Object.freeze({
  id: 'purism-librem-5-v2',
  sku: 'purism-librem-5-v2',
  type: 'external_crowdfunding',
  manufacturer: 'Purism',
  product: 'Librem 5 v2',
  price: 1599,
  currency: 'USD',
  checkout: 'external',
  deliveryGuaranteed: false,
  refundable: false,
  ambassadorCommission: false,
  partnershipStatus: 'proposed',
  campaignUrl: PURISM_CAMPAIGN_URL,
});

// Snapshot as of December 30, 2026 from Purism's official Librem 5 v2 campaign.
export const CAMPAIGN_SNAPSHOT = Object.freeze({
  asOfLabel: 'December 30, 2026',
  asOfIso: '2026-12-30',
  currentOrders: 225,
  goalOrders: 2500,
  remainingOrders: 2275,
  percentFunded: 9,
  deadlineIso: '2027-02-15',
  deadlineLabel: 'Feb 15, 2027',
  daysRemaining: 47,
  ordersPerDayNeeded: 49,
  targetDelivery: 'May 2028',
  unitPriceUsd: 1599,
  communityGoalOrders: 100,
  paymentPlanAvailable: true,
});

export const PRIVATE_ROUTES = Object.freeze([
  { id: 'overview', hash: '#private', label: 'Steadwell Private', shortLabel: 'Overview' },
  { id: 'purism', hash: '#private/purism', label: 'Purism × Librem 5 v2', shortLabel: 'Librem 5 v2' },
  { id: 'freedom', hash: '#private/freedom', label: '100 Hearts for Freedom', shortLabel: '100 Hearts' },
  { id: 'developers', hash: '#private/developers', label: 'RISC-V & PureOS', shortLabel: 'Developers' },
  { id: 'roadmap', hash: '#private/roadmap', label: 'Launch Roadmap', shortLabel: 'Roadmap' },
]);

export const PRIVATE_FAMILY = Object.freeze([
  {
    id: 'mobile',
    name: 'Steadwell Private Mobile',
    purpose: 'Purism-based personal terminal',
    status: 'Flagship dev target',
    detail: 'Built around the RISC-V Librem 5 v2 with physical hardware kill switches, PureOS, and native offline CoRA + Trellis.',
  },
  {
    id: 'desktop',
    name: 'Steadwell Private Desktop',
    purpose: 'Sovereign personal workstation',
    status: 'Collection',
    detail: 'Air-gap capable personal workstation pairing local models, encrypted storage, and Keystone hardware identity.',
  },
  {
    id: 'node',
    name: 'Steadwell Private Node',
    purpose: 'Private AI inference infrastructure',
    status: 'Collection',
    detail: 'Dedicated on-premise compute node that extends your mobile terminal over Swarm when you choose to reconnect.',
  },
  {
    id: 'studio',
    name: 'Steadwell Private Studio',
    purpose: 'Professional private computing',
    status: 'Collection',
    detail: 'High-memory private computing architecture for creative, legal, medical, and engineering teams.',
  },
  {
    id: 'os',
    name: 'Steadwell Private OS',
    purpose: 'Optional future system distribution',
    status: 'Exploratory',
    detail: 'Long-term open Linux distribution vision layered cleanly atop PureOS and upstream free software — never replacing user freedoms.',
  },
]);

export const ECOSYSTEM_STACK = Object.freeze([
  { id: 'cora', badge: 'C', name: 'CoRA', role: 'Local-first conversational intelligence', caption: 'Personal intelligence' },
  { id: 'trellis', badge: 'T', name: 'Trellis', role: 'User-owned, portable knowledge and memory', caption: 'Your portable memory' },
  { id: 'keystone', badge: 'K', name: 'Keystone', role: 'Authentication and cryptographic protection', caption: 'Identity & security' },
  { id: 'swarm', badge: 'S', name: 'Swarm', role: 'Adaptive distribution of inference workloads', caption: 'Distributed intelligence' },
  { id: 'access', badge: 'A', name: 'Access', role: 'Connection to personal and authorized remote compute', caption: 'Your private compute' },
  { id: 'heartbadge', badge: 'H', name: 'HeartBadge', role: 'Portable membership and credentials', caption: 'Membership & credentials' },
  { id: 'form', badge: 'F', name: 'Form', role: 'Interface for digital companions and physical robots', caption: 'Companions & robotics' },
]);

export const LIBREM_5_V2_SPECS = Object.freeze([
  { component: 'Processor', spec: 'SpacemiT K3, eight-core RISC-V' },
  { component: 'Memory', spec: '8 GB' },
  { component: 'Storage', spec: '128 GB' },
  { component: 'Display', spec: '5.7-inch, 720 × 1440' },
  { component: 'Operating system', spec: 'PureOS GNU/Linux' },
  { component: 'Battery', spec: 'Removable 4,500 mAh' },
  { component: 'Privacy', spec: 'Physical hardware kill switches' },
  { component: 'Connectivity', spec: 'Dual SIM, modular radios' },
  { component: 'Expansion', spec: 'Bootable microSD' },
  { component: 'Desktop convergence', spec: 'USB-C external display' },
  { component: 'Authentication', spec: 'Smart card slot' },
  { component: 'Audio', spec: '3.5 mm headphone jack' },
]);

export const HARDWARE_LIMITATIONS = Object.freeze([
  'NFC is not currently promised at launch, so HeartBadge tap functionality requires QR and alternative verification paths.',
  'Initial cellular support targets 4G, with 5G planned for later hardware revisions.',
  'Tamper-evident boot is not currently on the campaign roadmap.',
  'RISC-V graphics, drivers, power management, and Linux mobile application compatibility still require significant engineering work.',
  'An open instruction set (RISC-V) does not automatically mean every hardware component or firmware layer is open.',
]);

export const COMMUNITY_MILESTONES = Object.freeze([
  { supporters: 25, contributionUsd: 39975 },
  { supporters: 50, contributionUsd: 79950 },
  { supporters: 100, contributionUsd: 159900 },
  { supporters: 250, contributionUsd: 399750 },
  { supporters: 500, contributionUsd: 799500 },
  { supporters: 1000, contributionUsd: 1599000 },
]);

export const RISCV_ARCHITECTURE_LAYERS = Object.freeze([
  { level: '06', name: 'Human experience', detail: 'CoRA · Form · Trellis interface' },
  { level: '05', name: 'Personal intelligence', detail: 'Memory · Planning · Voice · Context' },
  { level: '04', name: 'Steadwell Swarm', detail: 'Scheduling · Routing · Resource allocation' },
  { level: '03', name: 'Flat Inference', detail: 'Quantized models · Native kernels · Runtime' },
  { level: '02', name: 'PureOS / Native Linux', detail: 'Drivers · Security · Device management' },
  { level: '01', name: 'RISC-V hardware', detail: 'Processor · Memory · Physical privacy' },
]);

// Explicitly engineering goals — NOT measured Librem 5 v2 benchmarks.
export const PERFORMANCE_TARGETS = Object.freeze([
  { capability: 'Trellis memory service', target: 'Under 64 MB RAM' },
  { capability: 'CoRA lightweight runtime', target: 'Under 128 MB excluding models' },
  { capability: 'Always-available local model', target: '135M–360M parameters' },
  { capability: 'Primary conversational model', target: '1B–3B quantized' },
  { capability: 'Experimental larger model', target: '7B quantized, subject to testing' },
  { capability: 'Voice acknowledgment', target: 'Within 2 seconds' },
  { capability: 'Offline memory retrieval', target: 'Fully supported' },
  { capability: 'Remote inference', target: 'Explicitly authorized' },
  { capability: 'Background telemetry', target: 'Disabled by default' },
  { capability: 'Core runtime', target: 'Native RISC-V executable (no browser, Node.js, or Python in production)' },
]);

export const LAUNCH_SEQUENCE = Object.freeze([
  {
    window: 'December 2026',
    title: 'Launch community support',
    detail: 'Introduce Steadwell Private, publish the Librem 5 v2 community campaign page, and open direct partnership outreach with Purism.',
  },
  {
    window: 'January–February 2027',
    title: 'Mobilize the community',
    detail: 'Promote 100 Hearts for Freedom ahead of the Feb 15, 2027 campaign deadline and establish the open RISC-V developer initiative.',
  },
  {
    window: 'Q1–Q2 2027',
    title: 'RISC-V engineering',
    detail: 'Port Trellis and our lightweight native inference runtime to existing RISC-V evaluation boards and Linux environments with reproducible benchmarks.',
  },
  {
    window: 'Q3–Q4 2027',
    title: 'Hardware integration',
    detail: 'Target developer kit and beta testing, contingent on Purism’s engineering and manufacturing schedule.',
  },
  {
    window: '2028',
    title: 'Steadwell Private Mobile',
    detail: 'Target commercial availability following hardware validation and a formal authorized distribution agreement.',
  },
]);

export const CROWDFUNDING_DISCLOSURES = Object.freeze([
  'All crowdfunding payments are made directly to Purism on puri.sm — Steadwell does not hold funds, process payments, or act as merchant of record for Librem 5 v2 campaign pledges.',
  'Purism explicitly states that campaign contributions are non-refundable and hardware delivery is projected (May 2028), not guaranteed.',
  'This is a rolling campaign: Purism may spend development funds before the 2,500-order target is reached.',
  'Steadwell’s 30-day retail return policy, hardware warranty, and ambassador commission program do not apply to external Purism crowdfunding pledges.',
  'Partnership status is currently proposed — no formal partnership, hardware allocation, reseller authorization, or software compatibility has been confirmed by Purism yet.',
]);

export function computeCommunityPlan(rawOrders = CAMPAIGN_SNAPSHOT.communityGoalOrders) {
  const parsed = Math.round(Number(rawOrders) || CAMPAIGN_SNAPSHOT.communityGoalOrders);
  const orders = Math.min(1000, Math.max(25, parsed));
  const directContributionUsd = orders * CAMPAIGN_SNAPSHOT.unitPriceUsd;
  const shareOfPurismGoalPct = Number(((orders / CAMPAIGN_SNAPSHOT.goalOrders) * 100).toFixed(1));
  const dailyCommunityTarget = Number((orders / CAMPAIGN_SNAPSHOT.daysRemaining).toFixed(1));
  return {
    orders,
    directContributionUsd,
    shareOfPurismGoalPct,
    dailyCommunityTarget,
  };
}

export function isExternalCrowdfundingPayload(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.type === 'external_crowdfunding') return true;
  if (body.product === EXTERNAL_CROWDFUNDING_LISTING.id || body.sku === EXTERNAL_CROWDFUNDING_LISTING.sku) return true;
  if (body.build && typeof body.build === 'object') {
    if (body.build.type === 'external_crowdfunding') return true;
    if (body.build.main === EXTERNAL_CROWDFUNDING_LISTING.id) return true;
  }
  return false;
}
