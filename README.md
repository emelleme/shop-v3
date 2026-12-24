# Steadwell Shop v3

The Steadwellian builder runs on Cloudflare Pages with Pages Functions, D1 order storage, and Stripe Checkout (US shipping, automatic Stripe Tax, and webhook order tracking). Robotics remains a separate quote/preview builder in the same app.

## Local preview and tests

Use Node.js 22 or newer.

```sh
node --test
python3 -m http.server 4173 --directory dist
```

To test the API routes (`functions/api/*`) with a local D1 database, copy your test keys into `.dev.vars` (gitignored) and run Wrangler Pages dev:

```sh
npx wrangler d1 migrations apply steadwell-shop-v3 --local
npx wrangler pages dev dist
```

`.dev.vars`:
```ini
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

## Cloudflare Pages deployment

| Setting | Value |
| --- | --- |
| Project | `steadwell-shop-v3` |
| URL | `https://steadwell-shop-v3.pages.dev` |
| Custom domain (pending DNS cutover) | `shop.steadwell.solutions` |
| Repository | `emelleme/shop-v3` |
| Production branch | `main` |
| Build command | `node --test` |
| Build output directory | `dist` |
| Compatibility date | `2026-12-24` |

### D1 databases

- Production (`DB`): `steadwell-shop-v3` (`d570c953-894f-45d9-be8b-8d850273c636`)
- Preview (`DB`): `steadwell-shop-v3-preview` (`ab23f5b9-e074-4e81-8475-21b65264708a`)

Schema migrations live in `migrations/0001_init.sql`.

### Required secrets (set in Cloudflare Pages dashboard, never in Git)

- `STRIPE_SECRET_KEY` — supports `sk_test_...` for end-to-end verification (uses dynamic `price_data`) and `sk_live_...` for live checkout (uses confirmed Stripe Price IDs in `functions/_lib/catalog.mjs`).
- `STRIPE_WEBHOOK_SECRET` — signing secret for `/api/stripe/webhook` (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`).

### Non-secret variables (`wrangler.jsonc`)

- `SITE_URL` — fallback canonical origin (`https://steadwell-shop-v3.pages.dev` until `shop.steadwell.solutions` cuts over)
- `ALLOWED_SHIPPING_COUNTRIES` — `US`
- `FREE_SHIPPING_UNTIL` — `2026-12-31T23:59:59-05:00` (after this timestamp, physical checkout returns `503` until a paid shipping rate is configured)
- `STRIPE_TAX_CODE` — `txcd_10000000` (Stripe Tax `automatic_tax: { enabled: true }`, default `exclusive`)

## Commerce status

- **Live-ready SKUs:** CoRA TH-01 ($499), Steadwell Sight: Halo Edition ($499), VITA Edge ($2,499), VITA Studio ($4,199), Foundry GX1 ($4,299), Steadwell Pocket ($499), Creator Pack ($299).
- **Pending price:** Steadwell Sound (custom 360 headphones) and QUACK remain excluded from checkout until their USD prices and Stripe Price IDs are added to `dist/model.mjs`, `functions/_lib/catalog.mjs`, and D1 `catalog_items`.
- **HeartBadge sponsorship:** Remains a client-side preview in this release; self-pay Stripe Checkout is live once `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are added.
- **Robotics:** Quote/preview only in this release.
