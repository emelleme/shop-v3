import { resolveProductLink } from '../../dist/product-links.mjs';

// Clean, shareable product URLs: /products/<slug> → /?product=<canonical-slug>.
// Preserves referral and campaign query params so ambassador links keep working.
export function productSlugFromRequest(url, params) {
  if (params?.slug) return String(params.slug);
  const match = url.pathname.match(/^\/products\/([^/]+)\/?$/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export async function handleProductLink({ request, params, nowMs = Date.now() } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const url = new URL(request.url);
  const link = resolveProductLink(productSlugFromRequest(url, params));
  if (!link) {
    return new Response(null, {
      status: 302,
      headers: {
        Location: new URL('/products/', url.origin).toString(),
        'Cache-Control': 'public, max-age=300',
      },
    });
  }
  const dest = new URL('/', url.origin);
  dest.searchParams.set('product', link.slug);
  for (const [key, value] of url.searchParams) {
    if (key !== 'product') dest.searchParams.set(key, value);
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: dest.toString(),
      'Cache-Control': 'public, max-age=300',
    },
  });
}

export const onRequestGet = handleProductLink;
export const onRequestHead = handleProductLink;
