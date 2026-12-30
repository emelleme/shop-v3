// Shared authoritative data & calculators for Steadwell Private™ & Librem 5 v2 × 100 Hearts for Freedom.
// Used by both the storefront UI (dist/private.mjs) and Cloudflare Pages Functions (catalog, checkout, pledge API).

export const PURISM_CAMPAIGN_URL = 'https://puri.sm/librem-5-v2-crowdfunding-campaign/';
export const PURISM_PRODUCTS_URL = 'https://puri.sm/products/';
export const PURISM_SHOP_URL = 'https://shop.puri.sm/shop/';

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
  communityGoalOrders: 2275,
  paymentPlanAvailable: true,
});

export const PRIVATE_ROUTES = Object.freeze([
  { id: 'overview', hash: '#private', label: 'Steadwell Private', shortLabel: 'Overview' },
  { id: 'purism', hash: '#private/purism', label: 'Purism × Steadwell Hardware', shortLabel: 'Purism (9)' },
  { id: 'freedom', hash: '#private/freedom', label: 'Hearts for Freedom · Full Goal', shortLabel: 'Full Goal' },
  { id: 'developers', hash: '#private/developers', label: 'RISC-V & PureOS', shortLabel: 'RISC-V' },
  { id: 'roadmap', hash: '#private/roadmap', label: 'Launch Roadmap', shortLabel: 'Roadmap' },
]);

export const PURISM_CATEGORIES = Object.freeze([
  { id: 'all', label: 'All Hardware' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'computing', label: 'Workstations & Nodes' },
  { id: 'security', label: 'Security Key' },
]);

// Complete Purism privacy-first hardware lineup mapped to Steadwell Private.
// All fulfillment & payments remain directly on puri.sm / shop.puri.sm while formal partnership is proposed.
export const PURISM_HARDWARE_CATALOG = Object.freeze([
  {
    id: 'purism-librem-5-v2',
    sku: 'purism-librem-5-v2',
    name: 'Librem 5 v2',
    category: 'mobile',
    steadwellRole: 'Steadwell Private Mobile · Flagship Dev Target',
    badge: 'Crowdfunding · May 2028 est.',
    priceUsd: 1599,
    priceLabel: '$1,599 · Campaign',
    listingType: 'external_crowdfunding',
    checkout: 'external',
    deliveryGuaranteed: false,
    refundable: false,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: PURISM_CAMPAIGN_URL,
    statusNote: '225 / 2,500 orders (9%) as of Dec 30, 2026 · Deadline Feb 15, 2027 · Payment plan on puri.sm',
    summary:
      'Eight-core SpacemiT K3 RISC-V smartphone running PureOS GNU/Linux with 8 GB RAM, 128 GB storage, physical kill switches, smart card slot, and USB-C convergence.',
    specs: [
      'SpacemiT K3, eight-core RISC-V',
      '8 GB RAM · 128 GB storage · microSD',
      '5.7" 720×1440 · PureOS GNU/Linux',
      'Physical hardware kill switches',
      'Removable 4,500 mAh · Smart card slot',
    ],
    steadwellPairing: 'Primary RISC-V target for native offline CoRA voice, Trellis memory, Swarm routing, and QR-verified HeartBadge.',
    pairLayers: ['CoRA', 'Trellis', 'Swarm', 'Keystone', 'HeartBadge'],
  },
  {
    id: 'purism-liberty-phone',
    sku: 'purism-liberty-phone',
    name: 'Liberty Phone',
    category: 'mobile',
    steadwellRole: 'Steadwell Private Mobile · USA Edition',
    badge: 'Made-in-USA Electronics',
    priceUsd: 1999,
    priceLabel: 'From $1,999',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/liberty-phone/',
    statusNote: 'Assembled in Purism’s US facility with secure audited supply chain on shop.puri.sm',
    summary:
      'High-assurance PureOS smartphone manufactured with USA-made electronics and strict supply-chain provenance — completely independent of Android and iOS.',
    specs: [
      'Electronics & PCB fabricated in USA',
      'PureOS GNU/Linux · Android/iOS-free',
      'Physical HW kill switches (cellular, Wi-Fi/BT, mic/cam)',
      '4,500 mAh user-replaceable battery',
      'Audited US domestic security supply chain',
    ],
    steadwellPairing: 'Executive & enterprise US-supply-chain terminal pairing Keystone credentials with private Steadwell Access tunnels.',
    pairLayers: ['CoRA', 'Keystone', 'Access', 'HeartBadge'],
  },
  {
    id: 'purism-librem-5',
    sku: 'purism-librem-5',
    name: 'Librem 5 (Gen 1)',
    category: 'mobile',
    steadwellRole: 'Open Linux Phone · Gen 1',
    badge: 'PureOS Mobile',
    priceUsd: 699,
    priceLabel: 'From $699',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-5/',
    statusNote: 'Original open-hardware PureOS reference phone on shop.puri.sm',
    summary:
      'The pioneering PureOS Linux smartphone with M.2 replaceable baseband/radio modules, replaceable battery, and physical hardware privacy switches.',
    specs: [
      'NXP i.MX 8M Quad ARM Cortex-A53',
      '3 GB RAM · 32 GB eMMC + microSD',
      '5.7" IPS 720×1440 · PureOS GNU/Linux',
      'M.2 replaceable cellular modem',
      'Physical hardware kill switches',
    ],
    steadwellPairing: 'Proven Linux mobile client for accessing self-hosted VITA Edge/Studio or Steadwell Access nodes away from big-tech mobile ecosystems.',
    pairLayers: ['Access', 'Keystone', 'HeartBadge'],
  },
  {
    id: 'purism-librem-16',
    sku: 'purism-librem-16',
    name: 'Librem 16',
    category: 'computing',
    steadwellRole: 'Steadwell Private Studio Laptop',
    badge: 'PureBoot Workstation',
    priceUsd: 2899,
    priceLabel: 'From $2,899',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-16/',
    statusNote: 'Current flagship 16" PureBoot laptop on shop.puri.sm',
    summary:
      '16-inch privacy workstation with 13th-Gen 10-core Intel i7, up to 64 GB RAM, up to 16 TB dual NVMe, PureBoot (coreboot + Heads), and hardware kill switches.',
    specs: [
      'Intel Core i7-13620H (10 cores, up to 4.9 GHz)',
      'Up to 64 GB DDR4 · Up to 16 TB dual M.2 NVMe',
      '16.0" IPS 1920×1200 (16:10, 400 nit)',
      'PureBoot (coreboot + Heads) · Neutralized Intel ME',
      'HW kill switches · 2× USB-C 100W PD + HDMI 2',
    ],
    steadwellPairing: 'Field workstation for running local quantized models, indexing large Trellis graphs, and compiling RISC-V builds with Verified Boot.',
    pairLayers: ['CoRA', 'Trellis', 'Swarm', 'Keystone', 'Form'],
  },
  {
    id: 'purism-librem-14',
    sku: 'purism-librem-14',
    name: 'Librem 14',
    category: 'computing',
    steadwellRole: 'Steadwell Private Laptop',
    badge: 'The Road Warrior',
    priceUsd: 1370,
    priceLabel: 'From $1,370',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-14/',
    statusNote: 'Classic 14" coreboot security laptop · check puri.sm for live stock',
    summary:
      'Purism’s ultra-portable 14-inch developer and travel laptop engineered around coreboot, PureBoot + Librem Key tamper alerts, disabled Intel ME, and kill switches.',
    specs: [
      'Intel Core i7-10710U (6 cores / 12 threads)',
      '14" matte IPS 1080p · Aluminum chassis',
      'Configurable up to 64 GB RAM & dual NVMe',
      'PureBoot + disabled Intel ME + kill switches',
      'Pairs directly with Librem Key anti-tamper',
    ],
    steadwellPairing: 'Compact air-gapped developer machine for journalists, engineers, and ambassadors carrying private Trellis notebooks on the road.',
    pairLayers: ['CoRA', 'Trellis', 'Keystone', 'Access'],
  },
  {
    id: 'purism-librem-11',
    sku: 'purism-librem-11',
    name: 'Librem 11',
    category: 'computing',
    steadwellRole: 'Steadwell Private Tablet',
    badge: '11.5" AMOLED · PureOS',
    priceUsd: null,
    priceLabel: 'PureOS 2-in-1',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-11/',
    statusNote: 'Next hardware revision tracked on puri.sm/products/librem-11/',
    summary:
      'Privacy-respecting 11.5-inch 2560×1600 AMOLED Linux tablet shipping with PureOS, PureBoot, an active 4,096-level tilt pen, and a detachable hard-wired keyboard.',
    specs: [
      '11.5" AMOLED multi-touch (2560×1600 @ 60 Hz)',
      '8 GB LPDDR4 RAM · 1 TB NVMe · Intel N5100',
      '4,096-pressure active pen + detachable keyboard',
      'PureOS GNU/Linux + PureBoot firmware',
      'No telemetry or mandatory Google/Apple account',
    ],
    steadwellPairing: 'Portable handwritten Trellis canvas and PureOS touch interface linking seamlessly to desktop/server Swarm nodes.',
    pairLayers: ['CoRA', 'Trellis', 'Access'],
  },
  {
    id: 'purism-librem-mini',
    sku: 'purism-librem-mini',
    name: 'Librem Mini',
    category: 'computing',
    steadwellRole: 'Steadwell Private Desktop',
    badge: 'Compact PureBoot PC',
    priceUsd: 699,
    priceLabel: 'From $699',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-mini/',
    statusNote: 'Purism ultra-small desktop · check puri.sm for generation availability',
    summary:
      'Pocket-sized 128 × 128 mm desktop PC supporting PureOS, coreboot/PureBoot, neutralized Intel ME, dual 4K monitors, up to 64 GB RAM, and Librem Key verification.',
    specs: [
      'Intel Core i7 quad-core · Up to 64 GB DDR4',
      '128 × 128 × 38 mm (~1 kg) quiet enclosure',
      'M.2 NVMe/SATA + 2.5" SATA bay',
      'PureBoot + disabled Intel ME + Librem Key',
      'HDMI 2.0 + DisplayPort (4K @ 60 Hz) + GbE',
    ],
    steadwellPairing: 'Low-wattage always-on Steadwell Private Desktop hosting home Trellis memory sync, Keystone auth, and local Swarm bridges.',
    pairLayers: ['Trellis', 'Swarm', 'Keystone', 'Access'],
  },
  {
    id: 'purism-librem-server',
    sku: 'purism-librem-server',
    name: 'Librem Server',
    category: 'computing',
    steadwellRole: 'Steadwell Private Node · 1U',
    badge: '1U PureBoot Rack Node',
    priceUsd: 2699,
    priceLabel: 'From $2,699 · Custom',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-server/',
    statusNote: 'Enterprise 1U configurations available via Purism inquiry',
    summary:
      '1U rack-mountable enterprise server hardened with PureBoot, disabled Intel Management Engine, up to 128 GB DDR4 across 4 DIMMs, and Librem Key tamper verification.',
    specs: [
      '1U Rackmount (17.2" W × 21.5" D) · Up to 128 GB DDR4',
      'Intel 8-core / server builds · IPMI 2.0 KVM',
      'Dual Intel i210 Gigabit Ethernet ports',
      'PureBoot + disabled Intel ME + tamper verification',
      'M.2 PCIe / SATA enterprise expansion',
    ],
    steadwellPairing: 'Sovereign organizational Steadwell Private Node powering private Access workspaces, Swarm inference queues, and multi-user Trellis vaults.',
    pairLayers: ['Swarm', 'Access', 'Keystone', 'Trellis'],
  },
  {
    id: 'purism-librem-key',
    sku: 'purism-librem-key',
    name: 'Librem Key',
    category: 'security',
    steadwellRole: 'Keystone × PureBoot Hardware Anchor',
    badge: 'Made in USA · USB Key',
    priceUsd: 59,
    priceLabel: 'From $59',
    listingType: 'external_hardware',
    checkout: 'external',
    deliveryGuaranteed: true,
    refundable: true,
    ambassadorCommission: false,
    partnershipStatus: 'proposed',
    purismUrl: 'https://puri.sm/products/librem-key/',
    statusNote: 'In stock on shop.puri.sm · OpenPGP & PureBoot tamper detection',
    summary:
      'Made-in-USA USB hardware security token that stores up to 4096-bit OpenPGP keys and blinks green or red with PureBoot Heads to prove BIOS & kernel integrity.',
    specs: [
      'Up to 4096-bit RSA & 512-bit ECC smart card',
      'Visual PureBoot BIOS/kernel tamper alert (green/red)',
      'Auto-lock screen when physically unplugged',
      'Hardware HOTP/TOTP 2FA + LUKS disk unlock',
      'Designed & manufactured in the USA',
    ],
    steadwellPairing: 'Pairs physical Purism boot attestation with Steadwell Keystone credentials, encrypted Trellis volumes, and verified Ambassador signing.',
    pairLayers: ['Keystone', 'HeartBadge', 'Access'],
  },
]);

export const PURISM_SECURITY_PILLARS = Object.freeze([
  {
    title: 'PureBoot (coreboot + Heads)',
    detail:
      'Replaces opaque proprietary BIOS/UEFI with audited open coreboot firmware, neutralizes the Intel Management Engine where supported, and cryptographically measures every boot against a hardware Librem Key.',
  },
  {
    title: 'Physical Hardware Kill Switches',
    detail:
      'Dedicated mechanical switches physically cut power to cellular baseband, Wi-Fi/Bluetooth, cameras, and microphones — ensuring zero silent software bypass or hidden radio transmission.',
  },
  {
    title: 'Transparent & US Supply Chain Options',
    detail:
      'Liberty Phone and Librem Key offer USA-manufactured electronics and audited chain-of-custody, while PureOS ships 100% free software approved without proprietary mobile telemetry.',
  },
]);

export function lookupPurismDevice(id) {
  return PURISM_HARDWARE_CATALOG.find((item) => item.id === id) || PURISM_HARDWARE_CATALOG[0];
}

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
  { supporters: 250, contributionUsd: 399750, note: '10% of 2,500 goal' },
  { supporters: 500, contributionUsd: 799500, note: '20% of 2,500 goal' },
  { supporters: 1000, contributionUsd: 1599000, note: '40% of 2,500 goal' },
  { supporters: 1500, contributionUsd: 2398500, note: '60% of 2,500 goal' },
  { supporters: 2275, contributionUsd: 3637725, note: 'Closes remaining gap → 2,500 funded' },
  { supporters: 2500, contributionUsd: 3997500, note: 'Full 100% campaign goal' },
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
    detail: 'Rally Hearts for Freedom to close all 2,275 remaining Librem 5 v2 orders (full 2,500 goal) ahead of Feb 15, 2027 and establish the open RISC-V developer initiative.',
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
  const orders = Math.min(CAMPAIGN_SNAPSHOT.goalOrders, Math.max(100, parsed));
  const directContributionUsd = orders * CAMPAIGN_SNAPSHOT.unitPriceUsd;
  const shareOfPurismGoalPct = Number(((orders / CAMPAIGN_SNAPSHOT.goalOrders) * 100).toFixed(1));
  const dailyCommunityTarget = Number((orders / CAMPAIGN_SNAPSHOT.daysRemaining).toFixed(1));
  const combinedOrders = Math.min(CAMPAIGN_SNAPSHOT.goalOrders, CAMPAIGN_SNAPSHOT.currentOrders + orders);
  const combinedFundedPct = Number(((combinedOrders / CAMPAIGN_SNAPSHOT.goalOrders) * 100).toFixed(1));
  return {
    orders,
    directContributionUsd,
    shareOfPurismGoalPct,
    dailyCommunityTarget,
    combinedOrders,
    combinedFundedPct,
  };
}

export function isExternalCrowdfundingPayload(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.type === 'external_crowdfunding' || body.type === 'external_purism_hardware') return true;
  const knownIds = new Set(PURISM_HARDWARE_CATALOG.map((p) => p.id));
  if (knownIds.has(body.product) || knownIds.has(body.sku)) return true;
  if (body.build && typeof body.build === 'object') {
    if (body.build.type === 'external_crowdfunding' || body.build.type === 'external_purism_hardware') return true;
    if (knownIds.has(body.build.main)) return true;
  }
  return false;
}

export function resolveExternalPurismPayload(body) {
  if (!isExternalCrowdfundingPayload(body)) return null;
  const candidateId = body?.product || body?.sku || body?.build?.main || 'purism-librem-5-v2';
  return PURISM_HARDWARE_CATALOG.find((p) => p.id === candidateId) || EXTERNAL_CROWDFUNDING_LISTING;
}
