# Steadwell Shop v3

The Steadwellian and Robotics builders run on Cloudflare Pages with Pages Functions, D1 order storage, and Stripe Checkout (US shipping, automatic Stripe Tax, and webhook order tracking). Robotics now features open-source **RoboParty Roboto 01 (`RP1` & `RP1 Pro`)** humanoids for live turnkey purchase, production slot deposit reservations, and institutional PO/wire quotations.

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
| URL | `https://shop.steadwell.solutions` (`https://steadwell-shop-v3.pages.dev`) |
| Custom domain | `shop.steadwell.solutions` |
| Repository | `emelleme/shop-v3` |
| Production branch | `main` |
| Build command | `node --test` |
| Build output directory | `dist` |
| Compatibility date | `2026-12-24` |

### D1 databases

- Production (`DB`): `steadwell-shop-v3` (`d570c953-894f-45d9-be8b-8d850273c636`)
- Preview (`DB`): `steadwell-shop-v3-preview` (`ab23f5b9-e074-4e81-8475-21b65264708a`)

Schema migrations live in `migrations/0001_init.sql`, `migrations/0002_fulfillment_crm.sql`, `migrations/0003_add_bluetooth_mic.sql`, `migrations/0004_promo_codes.sql`, `migrations/0005_robotics_rp1.sql`, `migrations/0006_steadwell_access.sql`, and `migrations/0007_heartbadge_auth.sql` (`orders`, `customers`, `order_events`, `webhook_events`, `catalog_items`, `promo_codes`, `member_passkeys`, `webauthn_challenges`).

### HeartBadge Connect, Customer Orders & Admin Console

- **Members:** Click **Connect** in the top navigation to pair with HeartBadge (QR scan, HeartDash approval link, 8-character HeartCode, shop passkey, or Proof of Pulse OIDC). Orders placed while signed in appear automatically under **My Orders** (`/#orders`), and earlier guest orders can be linked by order number + checkout email. Members can track packages, upload pending Sight prescriptions, add delivery notes, or request holds before shipment.
- **Admin console (`/admin`):** Restricted to HeartBadge members listed in `ADMIN_HEARTBADGE_USERS` (currently `tank`), enforced server-side on every `/api/admin/*` route via signed `HttpOnly` HeartBadge cookies (with `ADMIN_API_TOKEN` kept as an optional break-glass/CLI fallback).

### Required secrets (set in Cloudflare Pages dashboard, never in Git)

- `STRIPE_SECRET_KEY` — supports `sk_test_...` for end-to-end verification (uses dynamic `price_data`) and `sk_live_...` for live checkout (uses confirmed Stripe Price IDs in `functions/_lib/catalog.mjs`).
- `STRIPE_WEBHOOK_SECRET` — signing secret for `/api/stripe/webhook` (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`).
- `HEARTBADGE_RP_KEY` — HeartBadge Relying Party key for `/api/rp/heartcode/*` (enables QR Pair, 8-character HeartCodes, and WebAuthn passkeys on `shop.steadwell.solutions`).
- `HEARTBADGE_SESSION_SECRET` — HMAC secret signing `HttpOnly` HeartBadge session cookies (`__Host-steadwell_hb`).
- `HEARTBADGE_OIDC_CLIENT_ID` & `HEARTBADGE_OIDC_CLIENT_SECRET` — optional; enables one-click **Continue with HeartBadge** OIDC sign-in.
- `ADMIN_API_TOKEN` — optional break-glass/CLI fallback token for `/api/admin/*`.

### Non-secret variables (`wrangler.jsonc`)

- `SITE_URL` — fallback canonical origin (`https://shop.steadwell.solutions` in production)
- `HEARTBADGE_API_BASE` — `https://heartbadge.com`
- `HEARTBADGE_RP_ID` — `steadwell-shop`
- `ADMIN_HEARTBADGE_USERS` — comma-separated HeartBadge admin handles or `memberRef`s (default: `tank`)
- `ALLOWED_SHIPPING_COUNTRIES` — `US`
- `FLAT_SHIPPING_THRESHOLD_CENTS` — `29900` (orders strictly over `$299.00` pay flat-rate shipping; `$299.00` and under ship free)
- `FLAT_SHIPPING_AMOUNT_CENTS` — `4900` (`$49.00` flat-rate US shipping using Stripe shipping tax code `txcd_92010001`, `tax_behavior: exclusive`)
- `STRIPE_TAX_CODE` — `txcd_10000000` (Stripe Tax `automatic_tax: { enabled: true }`, default `exclusive`)

## Commerce status

- **Live-ready SKUs:** CoRA TH-01 ($499), Steadwell Sight: Halo Edition ($499 — open-source Brilliant Labs Halo customized with Alif B1 MCU/NPU, 640×480 camera & optional in-store custom cut Halo lenses shipped fitted in 1 package), Steadwell Sound Pocket ($299 — screenless Ø 36 mm audio wearable built on XIAO nRF52840 Sense + Zephyr/OpenPendant, offline microSD, USB-C, 95A TPU acoustic seal, magnetic lapel clip & pendant loop), Steadwell Bluetooth Mic ($35 — optional add-on on all packages), Local Trellis (included on-device brain), Steadwell Access Private Cloud ($6.99/mo or $69.99/yr Stripe subscription), VITA Edge ($2,499), VITA Studio ($4,199), Foundry GX1 ($4,299), Steadwell Pocket ($499), Creator Pack ($299).
- **Coupon codes:** Each priced product supports product-scoped coupon codes (starting with `FOUNDER37` on CoRA TH-01: $200 off, reducing $499 → $299, synced with Stripe coupon `itUWBWUl` / promotion code `promo_1UqLBOEXI0uHuSUF2pQXbLHG`). Manage or create new product codes in `/admin` → **Promo codes**.
- **HeartBadge sponsorship:** Remains a client-side preview in this release; self-pay Stripe Checkout is live on `steadwell-shop-v3` with `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` configured.
- **Steadwell Academy:** Free self-guided Open Campus (HeartBadge Wallet Academy, MIT 6.186 MASLab robotics, Starter Playbooks) and live **Workshop ($500)** / **Studio ($1,000)** cohorts are hosted at [`https://steadwell.solutions/start`](https://steadwell.solutions/start) with live Stripe Tax (`txcd_20060045`) and webhook receipts.
- **Robotics (For Sale Now):** Open-source **RoboParty Roboto 01 (`RP1` starting at $45,000 · `RP1 Pro` starting at $55,000)** with real-time 3D customization (two-tone armor & ROMOMO joint livery, Simple 0-DoF / OLED Screen 2-DoF / VLA Perception 2-DoF heads, 5-finger RP Hands & parallel grippers, Party OS + CoRA/Keystone stacks, 1–5 unit mixed fleet discounts) and three live checkout paths: $2,500/unit Stripe build-slot reservation deposit, full turnkey Stripe Checkout, and D1-backed institutional PO/wire quotations (`/api/robotics/inquiry`).
