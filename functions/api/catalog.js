import { DEFAULT_TAX_CODE, publicCatalogSnapshot, roboticsCatalogSnapshot } from '../_lib/catalog.mjs';
import { isFreeShippingActive, parseAllowedCountries, stripeModeFromKey } from '../_lib/stripe.mjs';

export function onRequestGet({ env }) {
  const stripeMode = stripeModeFromKey(env?.STRIPE_SECRET_KEY);
  const freeShipping = isFreeShippingActive(env);
  const allowedShippingCountries = parseAllowedCountries(env);

  return Response.json(
    {
      currency: 'usd',
      taxEnabled: true,
      taxBehavior: 'exclusive',
      taxCode: env?.STRIPE_TAX_CODE || DEFAULT_TAX_CODE,
      allowedShippingCountries,
      freeShipping: {
        active: freeShipping.active,
        until: freeShipping.until,
        label: freeShipping.active ? 'Free holiday shipping (US) through Dec 31, 2026' : null,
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
