import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { products, seed, restore, getBrains, estimate } from './dist/model.mjs';
import {
  productLinks,
  productGroups,
  resolveProductLink,
  buildDeepLinkState,
  productPath,
  normalizeProductSlug,
} from './dist/product-links.mjs';
import { handleProductLink } from './functions/products/[slug].js';
import { handleVanityReferral } from './functions/[handle].js';

test('Product link registry covers every Steadwellian product, robot and training package with unique SKU slugs', () => {
  const slugs = productLinks.map((entry) => entry.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'slugs must be unique');

  // Every Steadwellian product key is linked.
  for (const key of Object.keys(products)) {
    assert.ok(productLinks.some((e) => e.kind === 'steadwellian' && e.key === key), `missing product link for ${key}`);
  }
  // Live robotics models + training packages are linked.
  assert.ok(productLinks.some((e) => e.kind === 'robotics' && e.key === 'rp1' && e.slug === 'roboparty-rp1'));
  assert.ok(productLinks.some((e) => e.kind === 'robotics' && e.key === 'rp1-pro' && e.slug === 'roboparty-rp1-pro'));
  assert.ok(productLinks.some((e) => e.kind === 'training' && e.key === 'workshop' && e.slug === 'steadwell-training-workshop'));
  assert.ok(productLinks.some((e) => e.kind === 'training' && e.key === 'studio' && e.slug === 'steadwell-training-studio'));
  // Local Trellis has no SKU but still gets a stable slug.
  assert.equal(resolveProductLink('local-trellis')?.key, 'smol');
  // Every entry maps to a known group with a label.
  for (const entry of productLinks) {
    assert.ok(productGroups[entry.group], `unknown group ${entry.group}`);
    assert.equal(productPath(entry), `/products/${entry.slug}`);
  }
});

test('Product links resolve by canonical slug, internal key, alias, path or full URL', () => {
  assert.equal(resolveProductLink('cora-th-01')?.key, 'terminal');
  assert.equal(resolveProductLink('terminal')?.slug, 'cora-th-01');
  assert.equal(resolveProductLink('sight')?.slug, 'steadwell-sight');
  assert.equal(resolveProductLink('STEADWELL-SOUND')?.key, 'sound');
  assert.equal(resolveProductLink('/products/vita-edge/')?.key, 'edge');
  assert.equal(resolveProductLink('https://shop.steadwell.solutions/products/foundry-gx1?ref=anna')?.key, 'foundry');
  assert.equal(resolveProductLink('rp1')?.kind, 'robotics');
  assert.equal(resolveProductLink('rp1-pro')?.slug, 'roboparty-rp1-pro');
  assert.equal(resolveProductLink('quack')?.key, 'duck');

  // Bare "studio" is VITA Studio; training Studio uses explicit aliases/slug.
  assert.equal(resolveProductLink('studio')?.kind, 'steadwellian');
  assert.equal(resolveProductLink('studio')?.slug, 'vita-studio');
  assert.equal(resolveProductLink('steadwell-training-studio')?.kind, 'training');
  assert.equal(resolveProductLink('training-studio')?.kind, 'training');
  assert.equal(resolveProductLink('academy-workshop')?.kind, 'training');
  assert.equal(resolveProductLink('workshop')?.slug, 'steadwell-training-workshop');

  assert.equal(resolveProductLink('not-a-product'), null);
  assert.equal(resolveProductLink(''), null);
  assert.equal(normalizeProductSlug('  /Products/Cora-Th-01/  '), 'cora-th-01');
});

test('Deep links select the product, open the right build group, and satisfy prerequisites', () => {
  // Interface: swaps the main interface (even when it was previously an extra).
  const sight = buildDeepLinkState(seed(), resolveProductLink('steadwell-sight'));
  assert.equal(sight.group, 0);
  assert.equal(sight.build.main, 'sight');
  const asExtra = restore({ ...seed(), extras: ['sight'] });
  const swapped = buildDeepLinkState(asExtra, resolveProductLink('steadwell-sight'));
  assert.equal(swapped.build.main, 'sight');
  assert.equal(estimate(swapped.build).ids.includes('terminal'), true);

  // Brain: adds the brain to the active set and focuses it.
  const foundry = buildDeepLinkState(seed(), resolveProductLink('foundry-gx1'));
  assert.equal(foundry.group, 1);
  assert.ok(getBrains(foundry.build).includes('foundry'));
  assert.equal(foundry.focusBrain, 'foundry');
  const access = buildDeepLinkState(seed(), resolveProductLink('access'));
  assert.ok(getBrains(access.build).includes('access'));
  assert.equal(estimate(access.build).recurringCents, 699);

  // Accessory prerequisites: Pocket needs VITA Edge/Studio, Creator Pack needs VITA/Foundry.
  const pocket = buildDeepLinkState(seed(), resolveProductLink('steadwell-pocket'));
  assert.equal(pocket.group, 2);
  assert.ok(pocket.build.extras.includes('pocket'));
  assert.ok(getBrains(pocket.build).includes('edge'));
  const creator = buildDeepLinkState(seed(), resolveProductLink('model-pack-creator'));
  assert.ok(creator.build.extras.includes('creator'));
  assert.ok(getBrains(creator.build).includes('studio'));
  // Accessories without requirements just get added.
  const mic = buildDeepLinkState(seed(), resolveProductLink('steadwell-mic'));
  assert.ok(mic.build.extras.includes('mic'));
  const quack = buildDeepLinkState(seed(), resolveProductLink('quack'));
  assert.ok(quack.build.extras.includes('duck'));

  // Non-Steadwellian links are routed elsewhere (robotics / training), not through build state.
  assert.equal(buildDeepLinkState(seed(), resolveProductLink('roboparty-rp1')), null);
  assert.equal(buildDeepLinkState(seed(), resolveProductLink('steadwell-training-workshop')), null);
});

test('GET /products/:slug redirects to the canonical storefront link, keeping referral params', async () => {
  const request = (path, init) => new Request(`https://shop.steadwell.solutions${path}`, init);

  const sight = await handleProductLink({ request: request('/products/steadwell-sight?ref=anna') });
  assert.equal(sight.status, 302);
  assert.equal(sight.headers.get('location'), 'https://shop.steadwell.solutions/?product=steadwell-sight&ref=anna');

  // Aliases resolve to the canonical slug.
  const workshop = await handleProductLink({ request: request('/products/workshop') });
  assert.equal(workshop.status, 302);
  assert.equal(workshop.headers.get('location'), 'https://shop.steadwell.solutions/?product=steadwell-training-workshop');

  const rp1 = await handleProductLink({ request: request('/products/roboparty-rp1?ref=anna&utm_source=email') });
  assert.equal(rp1.headers.get('location'), 'https://shop.steadwell.solutions/?product=roboparty-rp1&ref=anna&utm_source=email');

  // HEAD works for link checkers.
  const head = await handleProductLink({ request: request('/products/vita-edge', { method: 'HEAD' }) });
  assert.equal(head.status, 302);
  assert.equal(head.headers.get('location'), 'https://shop.steadwell.solutions/?product=vita-edge');

  // Unknown slugs fall back to the product directory instead of leaking a 404.
  const unknown = await handleProductLink({ request: request('/products/definitely-not-real') });
  assert.equal(unknown.status, 302);
  assert.equal(unknown.headers.get('location'), 'https://shop.steadwell.solutions/products/');

  // Empty slug redirects to the directory too (no loop: /products/ is a static index).
  const empty = await handleProductLink({ request: request('/products/'), params: { slug: '' } });
  assert.equal(empty.status, 302);
  assert.equal(empty.headers.get('location'), 'https://shop.steadwell.solutions/products/');

  // Non-GET/HEAD is rejected.
  const post = await handleProductLink({ request: request('/products/vita-edge', { method: 'POST' }) });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
});

test('Ambassador vanity route reserves /products so it is never treated as a handle', async () => {
  let nextCalled = false;
  const res = await handleVanityReferral({
    request: new Request('https://shop.steadwell.solutions/products'),
    params: { handle: 'products' },
    env: {},
    next: () => {
      nextCalled = true;
      return new Response('asset fallback', { status: 200 });
    },
  });
  assert.equal(nextCalled, true);
  assert.equal(res.status, 200);
});

test('Static /products directory, sitemap and robots.txt stay in sync with every product link', () => {
  const directory = readFileSync(new URL('./dist/products/index.html', import.meta.url), 'utf8');
  const sitemap = readFileSync(new URL('./dist/sitemap.xml', import.meta.url), 'utf8');
  const robots = readFileSync(new URL('./dist/robots.txt', import.meta.url), 'utf8');

  for (const entry of productLinks) {
    assert.ok(directory.includes(`href="/products/${entry.slug}"`), `directory missing link for ${entry.slug}`);
    assert.ok(sitemap.includes(`https://shop.steadwell.solutions/products/${entry.slug}`), `sitemap missing ${entry.slug}`);
  }
  assert.ok(directory.includes('href="/products/"'));
  assert.ok(sitemap.includes('https://shop.steadwell.solutions/products/'));
  assert.match(robots, /Sitemap: https:\/\/shop\.steadwell\.solutions\/sitemap\.xml/);
  assert.match(robots, /Disallow: \/admin/);
});

