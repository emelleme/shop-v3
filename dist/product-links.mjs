// Canonical product links shared by the storefront SPA and the /products/:slug router.
// Every product gets a stable slug (its SKU) so /products/<slug> can be shared anywhere.
import {
  products,
  interfaces,
  brains,
  extras,
  getBrains,
  changeInterface,
  required,
  restore,
  trainingPackages,
  usd,
} from './model.mjs';
import { catalog as robotCatalog } from './robot-model.mjs';

export const productGroups = {
  interfaces: 'Interfaces',
  brains: 'Brains & private cloud',
  accessories: 'Accessories',
  robotics: 'Robotics',
  academy: 'Steadwell Academy',
};

function productGroupFor(key) {
  if (interfaces.includes(key)) return 'interfaces';
  if (brains.includes(key)) return 'brains';
  return 'accessories';
}

export const productLinks = [
  ...Object.entries(products).map(([key, p]) => ({
    slug: p.sku || (key === 'smol' ? 'local-trellis' : key),
    kind: 'steadwellian',
    key,
    group: productGroupFor(key),
    name: p.fullName || p.name,
    kindLabel: p.kind || '',
    priceLabel: p.price === null ? 'Coming soon' : p.price === 0 ? 'Included' : usd(p.price),
  })),
  ...robotCatalog.filter((m) => m.forSale).map((m) => ({
    slug: m.sku,
    kind: 'robotics',
    key: m.id,
    group: 'robotics',
    name: m.name,
    kindLabel: m.type || 'Humanoid',
    priceLabel: `From $${Number(m.base).toLocaleString('en-US')}`,
  })),
  ...Object.values(trainingPackages).map((t) => ({
    slug: t.sku,
    kind: 'training',
    key: t.id,
    group: 'academy',
    name: `Steadwell Academy · ${t.name}`,
    kindLabel: 'Live instructor-led training',
    priceLabel: usd(t.price),
  })),
];

const linkBySlug = new Map(productLinks.map((entry) => [entry.slug, entry]));
const linkByAlias = new Map();
for (const entry of productLinks) {
  linkByAlias.set(entry.slug, entry);
  if (entry.kind === 'steadwellian' || entry.kind === 'robotics') {
    linkByAlias.set(entry.key, entry);
  } else if (entry.kind === 'training') {
    linkByAlias.set(`training-${entry.key}`, entry);
    linkByAlias.set(`academy-${entry.key}`, entry);
    // Bare "workshop" is unambiguous; bare "studio" stays VITA Studio.
    if (entry.key === 'workshop') linkByAlias.set('workshop', entry);
  }
}

export function normalizeProductSlug(input) {
  let raw = String(input ?? '').trim().toLowerCase();
  if (!raw) return '';
  try {
    if (/^https?:\/\//.test(raw)) raw = new URL(raw).pathname;
  } catch {}
  raw = raw.replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '');
  raw = raw.replace(/^products\//, '');
  try {
    raw = decodeURIComponent(raw);
  } catch {}
  return raw;
}

export function resolveProductLink(input) {
  const slug = normalizeProductSlug(input);
  if (!slug) return null;
  return linkBySlug.get(slug) || linkByAlias.get(slug) || null;
}

export const productPath = (link) => `/products/${link.slug}`;
export const productUrl = (link, origin = '') => `${String(origin).replace(/\/+$/, '')}${productPath(link)}`;

// Pure deep-link state builder for Steadwellian products: selects the product,
// satisfies prerequisites (e.g. Pocket needs VITA Edge/Studio), and points to the build group.
export function buildDeepLinkState(build, link) {
  if (!link || link.kind !== 'steadwellian' || !products[link.key]) return null;
  const k = link.key;
  let next = build;
  let group = 2;
  if (interfaces.includes(k)) {
    next = changeInterface(build, k);
    group = 0;
  } else if (brains.includes(k)) {
    const want = new Set([...getBrains(build), k]);
    next = restore({ ...build, brains: brains.filter((b) => want.has(b)), brain: k, accessAddOn: false });
    group = 1;
  } else if (extras.includes(k)) {
    const wantBrains = new Set(getBrains(build));
    const current = brains.filter((b) => wantBrains.has(b));
    if (required(k, current)) {
      if (k === 'pocket') wantBrains.add('edge');
      else if (k === 'creator') wantBrains.add('studio');
    }
    const nextBrains = brains.filter((b) => wantBrains.has(b));
    next = restore({
      ...build,
      brains: nextBrains,
      brain: nextBrains[0],
      accessAddOn: false,
      extras: [...new Set([...build.extras, k])],
    });
    group = 2;
  }
  const focusBrain = brains.includes(k) ? k : (getBrains(next)[0] || 'smol');
  return { build: next, group, focusBrain };
}
