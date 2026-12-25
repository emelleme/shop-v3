import { DEFAULT_TAX_CODE, publicCatalogSnapshot, roboticsCatalogSnapshot } from '../_lib/catalog.mjs';
import { parseAllowedCountries, resolveShippingPolicy, stripeModeFromKey } from '../_lib/stripe.mjs';

export function onRequestGet({ env }) {
  const stripeMode = stripeModeFromKey(env?.STRIPE_SECRET_KEY);
  const shipping = resolveShippingPolicy(env);
  const allowedShippingCountries = parseAllowedCountries(env);

  return Response.json(
    {
      currency: 'usd',
      taxEnabled: true,
      taxBehavior: 'exclusive',
      taxCode: env?.STRIPE_TAX_CODE || DEFAULT_TAX_CODE,
      allowedShippingCountries,
      shipping,
      freeShipping: {
        active: false,
        until: null,
        label: null,
      },
      checkoutConfigured: Boolean(stripeMode && env?.DB),
      stripeMode,
      products: publicCatalogSnapshot(),
      robotics: roboticsCatalogSnapshot(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export function onRequestHead(context) {
  const res = onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
