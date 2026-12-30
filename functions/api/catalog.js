import {
  DEFAULT_TAX_CODE,
  externalCrowdfundingSnapshot,
  externalPurismHardwareSnapshot,
  publicCatalogSnapshot,
  roboticsCatalogSnapshot,
} from '../_lib/catalog.mjs';
import { parseAllowedCountries, resolveShippingPolicy, stripeModeFromKey } from '../_lib/stripe.mjs';
import { defaultTrainingSnapshot, listTrainingAvailability } from '../_lib/training.mjs';

export async function onRequestGet({ env }) {
  const stripeMode = stripeModeFromKey(env?.STRIPE_SECRET_KEY);
  const shipping = resolveShippingPolicy(env);
  const allowedShippingCountries = parseAllowedCountries(env);
  const training = env?.DB ? await listTrainingAvailability(env.DB) : defaultTrainingSnapshot();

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
      externalCrowdfunding: externalCrowdfundingSnapshot(),
      externalPurismHardware: externalPurismHardwareSnapshot(),
      training,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
