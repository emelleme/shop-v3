import { ambassadorPolicy, resolveReferrerIdentity } from './_lib/ambassadors.mjs';

const RESERVED_SLUGS = new Set([
  'admin',
  'legal',
  'api',
  'ambassador',
  'start',
  'assets',
  'models',
  'vendor',
  'cdn-cgi',
  'index',
  'shop',
  'products',
  'robotics',
  'orders',
  'cart',
  'checkout',
  'support',
  'privacy',
  'private',
  'purism',
  'freedom',
  'training',
  'academy',
  'terms',
  'returns',
  'warranty',
  'access',
  'custom',
  'security',
  'status',
  'health',
  'favicon',
  'robots',
  'sitemap',
]);

export async function handleVanityReferral({ request, params, env, next, nowMs = Date.now(), fetchImpl = fetch }) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return typeof next === 'function' ? next() : new Response('Method Not Allowed', { status: 405 });
  }

  const raw = String(params?.handle || '').trim();
  const clean = raw.replace(/^@+/, '');
  const lower = clean.toLowerCase();
  if (lower === 'private' || lower === 'purism' || lower === 'freedom') {
    const url = new URL(request.url);
    const dest = new URL('/', url.origin);
    dest.hash = lower === 'private' ? '#private' : `#private/${lower}`;
    return Response.redirect(dest.toString(), 302);
  }
  if (lower === 'training' || lower === 'academy') {
    const url = new URL(request.url);
    const dest = new URL('/', url.origin);
    dest.hash = '#training';
    return Response.redirect(dest.toString(), 302);
  }
  if (
    !clean ||
    clean.includes('.') ||
    clean.includes('/') ||
    RESERVED_SLUGS.has(lower) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(clean)
  ) {
    return typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
  }

  if (!env?.DB) {
    return typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
  }

  const policy = ambassadorPolicy(env, nowMs);
  if (!policy.enabled) {
    return typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
  }

  try {
    const resolved = await resolveReferrerIdentity(env.DB, env, clean, { fetchImpl, upsert: false });
    if (!resolved.found || !resolved.memberRef) {
      return typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
    }

    const url = new URL(request.url);
    const canonical =
      (resolved.handle && !/^HB-[FL]-/i.test(resolved.handle) ? resolved.handle : null) ||
      resolved.hbReferralCode ||
      clean;

    const dest = new URL('/', url.origin);
    dest.searchParams.set('ref', canonical);
    const tab = (url.searchParams.get('tab') || url.searchParams.get('section') || '').toLowerCase();
    if (tab === 'robotics' || tab === 'robots') {
      dest.hash = '#robotics';
    }

    const isHttps = url.protocol === 'https:';
    const cookieParts = [
      `sw_ref=${encodeURIComponent(canonical)}`,
      'Path=/',
      'Max-Age=604800',
      'SameSite=Lax',
    ];
    if (isHttps) cookieParts.push('Secure');

    return new Response(null, {
      status: 302,
      headers: {
        Location: dest.toString(),
        'Set-Cookie': cookieParts.join('; '),
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch {
    return typeof next === 'function' ? next() : new Response('Not Found', { status: 404 });
  }
}

export const onRequestGet = handleVanityReferral;
export const onRequestHead = handleVanityReferral;
