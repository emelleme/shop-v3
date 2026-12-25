// Authoritative optical lens options, prescription ranges, and server/client pricing (USD cents)
// for Steadwell Sight: Halo Edition (cut-to-frame Brilliant Labs Halo lenses).

export const PRISM_PRICE_CENTS = 1900;
export const BRONZE_AR_COATING_CENTS = 1000;

export const LENS_USAGES = [
  { id: 'distance', name: 'Distance', desc: 'Everyday lenses for seeing objects far away', needsRx: true },
  { id: 'progressive', name: 'Progressive', desc: 'Lenses for seeing up close, far away, and in between', needsRx: true },
  { id: 'reading', name: 'Reading', desc: 'Lenses for reading close up', needsRx: true, supportsReaders: true },
  { id: 'occupational', name: 'Occupational', desc: 'To work at the computer and see at arm’s length distances', needsRx: true },
  { id: 'non_rx', name: 'Non-Prescription', desc: 'Clear, blue light, Transitions® or sun lenses with no corrective power', needsRx: false },
];

export const READY_READER_POWERS = [
  '+0.25', '+0.50', '+0.75', '+1.00',
  '+1.25', '+1.50', '+1.75', '+2.00',
  '+2.25', '+2.50', '+2.75', '+3.00',
  '+3.25', '+3.50', '+3.75', '+4.00',
];

export const LENS_PACKAGES = [
  {
    id: 'bronze',
    name: 'Bronze',
    index: '1.50',
    thinBadge: '',
    recommended: false,
    priceCents: 2900,
    coatings: 'No coatings',
    desc: '1.5 lens index with no coatings.',
    thicknessLevel: 1,
  },
  {
    id: 'silver',
    name: 'Silver',
    index: '1.50',
    thinBadge: '',
    recommended: false,
    priceCents: 3900,
    coatings: 'Scratch-resistant & anti-reflective',
    desc: '1.5 lens index with scratch-resistant and anti-reflective coatings.',
    thicknessLevel: 1,
  },
  {
    id: 'polycarbonate',
    name: 'Polycarbonate',
    index: '1.59',
    thinBadge: '22% thinner',
    recommended: false,
    priceCents: 4900,
    coatings: 'Extra durable, scratch-resistant, AR & UV 400',
    desc: '1.59 lens index with extra durable lenses, scratch-resistant, anti-reflective and UV 400 coatings.',
    thicknessLevel: 2,
  },
  {
    id: 'gold',
    name: 'Gold',
    index: '1.61',
    thinBadge: '25% thinner',
    recommended: true,
    priceCents: 6900,
    coatings: 'Scratch-resistant, anti-reflective & UV 400',
    desc: '1.61 lens index with scratch-resistant, anti-reflective, and UV 400 coatings.',
    thicknessLevel: 3,
  },
  {
    id: 'diamond',
    name: 'Diamond',
    index: '1.67',
    thinBadge: '40% thinner',
    recommended: false,
    priceCents: 9900,
    coatings: 'Scratch-resistant, AR, UV 400 & super-hydrophobic',
    desc: '1.67 lens index with scratch-resistant, anti-reflective, UV 400, and super-hydrophobic coatings.',
    thicknessLevel: 4,
  },
  {
    id: 'platinum',
    name: 'Platinum',
    index: '1.74',
    thinBadge: '60% thinner',
    recommended: false,
    priceCents: 13900,
    coatings: 'Scratch-resistant, AR, UV 400 & super-hydrophobic',
    desc: '1.74 lens index with scratch-resistant, anti-reflective, UV 400, and super-hydrophobic coatings.',
    thicknessLevel: 5,
  },
];

export const LENS_ADDONS = [
  {
    id: 'clear',
    name: 'Clear',
    shortName: 'No Tint',
    priceCents: 0,
    priceLabel: 'FREE',
    desc: 'Complimentary transparent lenses',
    colors: [],
  },
  {
    id: 'bluelight',
    name: 'zFORT® Blue Light',
    shortName: 'zFORT® Blue Light',
    priceCents: 2900,
    priceLabel: '$29',
    desc: 'Protect your eyes from harmful wavelengths emitted from digital screens',
    colors: [],
  },
  {
    id: 'transitions',
    name: 'Transitions® & Photochromic',
    shortName: 'Transitions®',
    priceCents: 6900,
    priceLabel: '$69',
    desc: 'Darken outdoors in bright sunlight and revert back to clear indoors',
    colors: ['Gray', 'Brown', 'Graphite Green'],
  },
  {
    id: 'sunglasses',
    name: 'Sunglasses',
    shortName: 'Sun Tint',
    priceCents: 2900,
    priceLabel: 'from $29',
    desc: 'Add dark tint, mirrored finish, or polarization to your Halo lenses',
    colors: ['Dark Gray', 'Brown', 'G-15 Green'],
    variants: [
      { id: 'tinted', name: 'Standard Tint', priceCents: 2900 },
      { id: 'mirrored', name: 'Mirrored', priceCents: 4900 },
      { id: 'polarized', name: 'Polarized', priceCents: 5900 },
    ],
  },
];

export const GENDERS = ['Male', 'Female', 'Non-binary / Prefer not to say'];

export function generateStepValues(min, max, step = 0.25, signed = true) {
  const out = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i += 1) {
    const val = Math.round((min + i * step) * 100) / 100;
    const abs = Math.abs(val).toFixed(2);
    if (val === 0) out.push('0.00');
    else out.push(signed ? `${val > 0 ? '+' : '-'}${abs}` : abs);
  }
  return out;
}

export const SPH_VALUES = ['None', ...generateStepValues(-12, 8, 0.25, true)];
export const CYL_VALUES = ['None', ...generateStepValues(-6, 6, 0.25, true)];
export const AXIS_VALUES = ['None', ...Array.from({ length: 180 }, (_, i) => String(i + 1))];
export const ADD_VALUES = ['None', ...generateStepValues(0.75, 3.5, 0.25, true)];
export const PD_SINGLE_VALUES = ['None', ...Array.from({ length: 61 }, (_, i) => (50 + i * 0.5).toFixed(1).replace(/\.0$/, ''))];
export const PD_DUAL_VALUES = ['None', ...Array.from({ length: 31 }, (_, i) => (25 + i * 0.5).toFixed(1).replace(/\.0$/, ''))];
export const PRISM_DIOPTER_VALUES = ['None', ...generateStepValues(0.25, 5, 0.25, false)];
export const PRISM_BASE_V = ['None', 'Up', 'Down'];
export const PRISM_BASE_H = ['None', 'In', 'Out'];
export const BIRTH_YEARS = Array.from({ length: 96 }, (_, i) => String(2020 - i));

const USAGE_MAP = Object.fromEntries(LENS_USAGES.map((u) => [u.id, u]));
const PACKAGE_MAP = Object.fromEntries(LENS_PACKAGES.map((p) => [p.id, p]));
const ADDON_MAP = Object.fromEntries(LENS_ADDONS.map((a) => [a.id, a]));
const SUN_VARIANT_MAP = Object.fromEntries(LENS_ADDONS.find((a) => a.id === 'sunglasses').variants.map((v) => [v.id, v]));

export function createDefaultSightLens() {
  return {
    usage: 'distance',
    readingMode: 'rx',
    readerPower: '+1.50',
    rxMode: 'manual',
    birthYear: '',
    gender: '',
    od: { sph: 'None', cyl: 'None', axis: 'None', add: 'None' },
    os: { sph: 'None', cyl: 'None', axis: 'None', add: 'None' },
    dualPd: false,
    pd: 'None',
    pdRight: 'None',
    pdLeft: 'None',
    prism: false,
    prismOd: { v: 'None', baseV: 'None', h: 'None', baseH: 'None' },
    prismOs: { v: 'None', baseV: 'None', h: 'None', baseH: 'None' },
    notes: '',
    rxFile: null,
    packageId: 'gold',
    addonId: 'clear',
    sunVariant: 'tinted',
    tintColor: '',
    arCoating: false,
  };
}

function pickIn(list, val, fallback = 'None') {
  const s = typeof val === 'number' ? String(val) : typeof val === 'string' ? val.trim() : '';
  return list.includes(s) ? s : fallback;
}

function sanitizeEye(raw) {
  const sph = pickIn(SPH_VALUES, raw?.sph, 'None');
  const cyl = pickIn(CYL_VALUES, raw?.cyl, 'None');
  const hasCyl = cyl !== 'None' && cyl !== '0.00';
  const axis = hasCyl ? pickIn(AXIS_VALUES, raw?.axis, 'None') : 'None';
  const add = pickIn(ADD_VALUES, raw?.add, 'None');
  return { sph, cyl, axis, add };
}

function sanitizePrismEye(raw) {
  const v = pickIn(PRISM_DIOPTER_VALUES, raw?.v, 'None');
  const baseV = v !== 'None' ? pickIn(PRISM_BASE_V, raw?.baseV, 'None') : 'None';
  const h = pickIn(PRISM_DIOPTER_VALUES, raw?.h, 'None');
  const baseH = h !== 'None' ? pickIn(PRISM_BASE_H, raw?.baseH, 'None') : 'None';
  return { v, baseV, h, baseH };
}

function sanitizeRxFile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.replace(/[^\w .()-]/g, '').trim().slice(0, 100) : '';
  if (!name) return null;
  const type = typeof raw.type === 'string' && /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(raw.type)
    ? raw.type
    : 'application/octet-stream';
  const size = Number.isInteger(raw.size) && raw.size >= 0 ? Math.min(raw.size, 10 * 1024 * 1024) : 0;
  // Keep dataUrl bounded so D1 row storage & JSON requests stay fast and reliable.
  let dataUrl = null;
  if (typeof raw.dataUrl === 'string' && raw.dataUrl.length <= 360_000 && /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(raw.dataUrl)) {
    dataUrl = raw.dataUrl;
  }
  return { name, type, size, dataUrl };
}

export function sanitizeSightLens(raw) {
  if (!raw || typeof raw !== 'object' || !raw.usage || raw.usage === 'none') return null;
  if (!Object.hasOwn(USAGE_MAP, raw.usage)) return null;

  const usage = raw.usage;
  const readingMode = usage === 'reading' && raw.readingMode === 'readers' ? 'readers' : 'rx';
  const readerPower = pickIn(READY_READER_POWERS, raw.readerPower, '+1.50');

  let rxMode;
  if (usage === 'non_rx') {
    rxMode = 'none';
  } else if (usage === 'reading' && readingMode === 'readers') {
    rxMode = 'readers';
  } else if (['manual', 'upload', 'send_later'].includes(raw.rxMode)) {
    rxMode = raw.rxMode;
  } else {
    rxMode = 'manual';
  }

  const birthYear = pickIn(BIRTH_YEARS, raw.birthYear, '');
  const gender = GENDERS.includes(raw.gender) ? raw.gender : '';
  const od = sanitizeEye(raw.od);
  const os = sanitizeEye(raw.os);
  const dualPd = Boolean(raw.dualPd);
  const pd = dualPd ? 'None' : pickIn(PD_SINGLE_VALUES, raw.pd, 'None');
  const pdRight = dualPd ? pickIn(PD_DUAL_VALUES, raw.pdRight, 'None') : 'None';
  const pdLeft = dualPd ? pickIn(PD_DUAL_VALUES, raw.pdLeft, 'None') : 'None';
  const prism = rxMode === 'manual' && Boolean(raw.prism);
  const prismOd = prism ? sanitizePrismEye(raw.prismOd) : { v: 'None', baseV: 'None', h: 'None', baseH: 'None' };
  const prismOs = prism ? sanitizePrismEye(raw.prismOs) : { v: 'None', baseV: 'None', h: 'None', baseH: 'None' };
  const notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 300) : '';
  const rxFile = rxMode === 'upload' ? sanitizeRxFile(raw.rxFile) : null;

  const packageId = Object.hasOwn(PACKAGE_MAP, raw.packageId) ? raw.packageId : 'gold';
  const addonId = Object.hasOwn(ADDON_MAP, raw.addonId) ? raw.addonId : 'clear';
  const sunVariant = addonId === 'sunglasses' && Object.hasOwn(SUN_VARIANT_MAP, raw.sunVariant) ? raw.sunVariant : 'tinted';
  const addonMeta = ADDON_MAP[addonId];
  let tintColor = '';
  if (addonMeta.colors.length) {
    tintColor = addonMeta.colors.includes(raw.tintColor) ? raw.tintColor : addonMeta.colors[0];
  }
  const arCoating = packageId === 'bronze' && Boolean(raw.arCoating);

  return {
    usage,
    readingMode,
    readerPower,
    rxMode,
    birthYear,
    gender,
    od,
    os,
    dualPd,
    pd,
    pdRight,
    pdLeft,
    prism,
    prismOd,
    prismOs,
    notes,
    rxFile,
    packageId,
    addonId,
    sunVariant,
    tintColor,
    arCoating,
  };
}

export function isSightLensConfigured(raw) {
  return sanitizeSightLens(raw) !== null;
}

export function validateManualRx(lens) {
  if (!lens || lens.rxMode !== 'manual') return { ok: true, error: '' };
  if (!lens.birthYear) return { ok: false, error: 'Select your birth year (required by the optical lab).' };
  if (!lens.gender) return { ok: false, error: 'Select gender (required by the optical lab).' };
  const hasAnyPower = [lens.od?.sph, lens.od?.cyl, lens.od?.add, lens.os?.sph, lens.os?.cyl, lens.os?.add]
    .some((v) => v && v !== 'None');
  if (!hasAnyPower) {
    return { ok: false, error: 'Enter at least one Sphere (SPH) or Cylinder (CYL) value, or choose “Send later”.' };
  }
  if (lens.od?.cyl && lens.od.cyl !== 'None' && lens.od.cyl !== '0.00' && (!lens.od.axis || lens.od.axis === 'None')) {
    return { ok: false, error: 'Select Axis (AXI) for OD (Right) because Cylinder (CYL) is set.' };
  }
  if (lens.os?.cyl && lens.os.cyl !== 'None' && lens.os.cyl !== '0.00' && (!lens.os.axis || lens.os.axis === 'None')) {
    return { ok: false, error: 'Select Axis (AXI) for OS (Left) because Cylinder (CYL) is set.' };
  }
  if (lens.prism) {
    const hasPrismVal = [lens.prismOd?.v, lens.prismOd?.h, lens.prismOs?.v, lens.prismOs?.h].some((v) => v && v !== 'None');
    if (!hasPrismVal) return { ok: false, error: 'Select at least one Prism value or uncheck “Add prism”.' };
    if (lens.prismOd?.v !== 'None' && lens.prismOd?.baseV === 'None') return { ok: false, error: 'Select Vertical Base (Up/Down) for OD (Right) prism.' };
    if (lens.prismOd?.h !== 'None' && lens.prismOd?.baseH === 'None') return { ok: false, error: 'Select Horizontal Base (In/Out) for OD (Right) prism.' };
    if (lens.prismOs?.v !== 'None' && lens.prismOs?.baseV === 'None') return { ok: false, error: 'Select Vertical Base (Up/Down) for OS (Left) prism.' };
    if (lens.prismOs?.h !== 'None' && lens.prismOs?.baseH === 'None') return { ok: false, error: 'Select Horizontal Base (In/Out) for OS (Left) prism.' };
  }
  return { ok: true, error: '' };
}

export function sightLensQuote(raw) {
  const lens = sanitizeSightLens(raw);
  if (!lens) {
    return {
      configured: false,
      totalCents: 0,
      title: 'Standard clear plano lenses',
      shortSummary: 'Standard non-Rx clear lenses (Included)',
      rxBadge: 'Included',
      lines: [],
      lens: null,
    };
  }

  const usageMeta = USAGE_MAP[lens.usage];
  const pkgMeta = PACKAGE_MAP[lens.packageId];
  const addonMeta = ADDON_MAP[lens.addonId];
  const sunVarMeta = lens.addonId === 'sunglasses' ? SUN_VARIANT_MAP[lens.sunVariant] : null;
  const addonCents = sunVarMeta ? sunVarMeta.priceCents : addonMeta.priceCents;
  const addonLabel = sunVarMeta
    ? `${sunVarMeta.name}${lens.tintColor ? ` · ${lens.tintColor}` : ''}`
    : `${addonMeta.name}${lens.tintColor ? ` · ${lens.tintColor}` : ''}`;

  const lines = [
    { key: 'package', label: `Lens Index: ${pkgMeta.name} (${pkgMeta.index})`, amountCents: pkgMeta.priceCents },
    { key: 'addon', label: `Lens Tint: ${addonLabel}`, amountCents: addonCents },
  ];
  if (lens.arCoating && lens.packageId === 'bronze') {
    lines.push({ key: 'ar', label: 'Anti-Reflective & Scratch-Resistant Coating', amountCents: BRONZE_AR_COATING_CENTS });
  }
  if (lens.prism) {
    lines.push({ key: 'prism', label: 'Prism Correction', amountCents: PRISM_PRICE_CENTS });
  }

  const totalCents = lines.reduce((sum, l) => sum + l.amountCents, 0);

  let rxBadge = 'Non-Rx';
  if (lens.rxMode === 'readers') rxBadge = `Readers ${lens.readerPower}`;
  else if (lens.rxMode === 'manual') rxBadge = lens.prism ? 'Rx + Prism' : 'Rx entered';
  else if (lens.rxMode === 'upload') rxBadge = lens.rxFile ? `Rx file: ${lens.rxFile.name}` : 'Rx upload';
  else if (lens.rxMode === 'send_later') rxBadge = 'Send Rx after order';

  const usageLabel = lens.rxMode === 'readers' ? `Ready Readers (${lens.readerPower})` : usageMeta.name;
  const parts = [usageLabel, `${pkgMeta.name} ${pkgMeta.index}`];
  if (lens.addonId !== 'clear') parts.push(addonLabel);
  if (lens.arCoating && lens.packageId === 'bronze') parts.push('AR + Scratch');
  if (lens.prism) parts.push('Prism');

  return {
    configured: true,
    totalCents,
    title: 'Custom Cut Halo Lenses',
    usageLabel,
    packageMeta: pkgMeta,
    addonLabel,
    addonCents,
    rxBadge,
    shortSummary: parts.join(' · '),
    lines,
    lens,
  };
}

export function buildOpticalAgentPayload(raw) {
  const q = sightLensQuote(raw);
  if (!q.configured) return null;
  const l = q.lens;
  return {
    fulfillmentMode: 'autonomous_optical_agent',
    partner: 'smartbuyglasses.com',
    frameProduct: 'Brilliant Labs Cut Lens Halo',
    frameColorSize: 'Black, Large',
    singlePackageBundle: true,
    usage: l.usage,
    usageLabel: q.usageLabel,
    rxMode: l.rxMode,
    readerPower: l.rxMode === 'readers' ? l.readerPower : null,
    patient: l.rxMode === 'manual' ? { birthYear: l.birthYear || null, gender: l.gender || null } : null,
    prescription: l.rxMode === 'manual'
      ? {
          od: l.od,
          os: l.os,
          pd: l.dualPd ? { dual: true, right: l.pdRight, left: l.pdLeft } : { dual: false, single: l.pd },
          prism: l.prism ? { enabled: true, od: l.prismOd, os: l.prismOs } : { enabled: false },
        }
      : null,
    rxFile: l.rxFile ? { name: l.rxFile.name, type: l.rxFile.type, size: l.rxFile.size, attached: Boolean(l.rxFile.dataUrl) } : null,
    notes: l.notes || '',
    lensPackage: { id: l.packageId, name: q.packageMeta.name, index: q.packageMeta.index, priceCents: q.packageMeta.priceCents },
    addon: { id: l.addonId, label: q.addonLabel, sunVariant: l.addonId === 'sunglasses' ? l.sunVariant : null, tintColor: l.tintColor || null, priceCents: q.addonCents },
    bronzeArUpgrade: l.arCoating,
    totalCents: q.totalCents,
  };
}
