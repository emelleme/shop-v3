# Steadwell Shop v3

The Steadwellian and Robotics builders run on Cloudflare Pages with Pages Functions, D1 order storage, and Stripe Checkout (US shipping, automatic Stripe Tax, and webhook order tracking). Robotics now features open-source **RoboParty Roboto 01 (`RP1` & `RP1 Pro`)** humanoids for live turnkey purchase, production slot deposit reservations, and institutional PO/wire quotations.

## Steadwell Form

**Characters that build character.** Form Studio lets creators explore a robot on screen. The [Form Base v1 working draft](FORM-BASE-V1.md) describes how a saved design could target a physical platform. The contracts and examples here are for implementation review. The branch still uses the existing browser save format.

| Intent | Entry point | Status on this branch |
| --- | --- | --- |
| Introduce Form | `/#form` | Opens Studio today. Planned home for the four foundations and two pilots |
| Browse reviewed designs | `/#form/gallery` | Planned |
| Create a preview | `/#form/studio` | Available with `/desktop`, `/rolling` and `/walking` starter suffixes. Digital is the default project target when hardware is undecided |
| Reopen a design | `/#form/my-forms` | Planned. Use Saved builds today |
| Configure hardware | `/#robotics` | Existing robot builder. Keep `/#robotics/custom` as a Studio alias and preserve checkout links |

### Implementation sequence

1. **One storefront.** Keep routing, HeartBadge sign-in, Stripe products, referrals and fulfillment in shop-v3. Use [form-studio.mjs](dist/form-studio.mjs) for route parsing and [app.mjs](dist/app.mjs) for session return. Keep private prompts and account IDs out of links. Preserve applicable referral query parameters before the hash.
2. **Project saves.** Integrate the [project schema](schemas/form-project-v1.schema.json) at the save and import boundary in [robotics.mjs](dist/robotics.mjs). Follow the [migration rules](FORM-BASE-V1.md#saving-and-migration). Preserve orders, quotes and existing builds. A saved creation never grants access to a SKU.
3. **Curated Gallery.** Map [robot-model.mjs](dist/robot-model.mjs) catalog IDs to reviewed [Gallery entries](schemas/form-gallery-v1.schema.json). Render scope-specific attribution and availability in the robotics UI. Keep pending assets private. Start with [rolling Roo-Roo](examples/forms/roo.gallery.json) and [RoboParty RP1](examples/forms/rp1.gallery.json) for review.
4. **Short URL.** After testing, a proposed `form.steadwell.solutions` redirect can lead to `https://shop.steadwell.solutions/#form`. Use a reversible redirect and test scans, sign-in return and referral continuity before printing QR codes. No DNS or redirect is configured here.
5. **Developer hub.** When hardware is qualified, publish versioned CAD, printable kits, pinouts, firmware interfaces, simulations and a community registry on the Form domain. Keep printed URLs stable and deep-link products and orders to the shop.

### Validate the draft contracts

Use Python 3.10+ in a development environment. The validator runs offline once its dependency is installed. It adds no storefront dependency.

```sh
python3 -m pip install 'jsonschema>=4.18,<5'
python3 tools/check-forms.py
node --test form-studio.test.mjs
```

The checker validates both schemas, all [sample files](examples/forms) and rejected inputs. Compare the [screen-only project](examples/forms/digital.json) with the [rolling study](examples/forms/roo-roll.json). Both are digital previews. Only the latter declares a hardware target. The Gallery samples remain pending and contain no publishable media.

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

Schema migrations live in `migrations/0001_init.sql`, `migrations/0002_fulfillment_crm.sql`, `migrations/0003_add_bluetooth_mic.sql`, `migrations/0004_promo_codes.sql`, `migrations/0005_robotics_rp1.sql`, `migrations/0006_steadwell_access.sql`, `migrations/0007_heartbadge_auth.sql`, and `migrations/0015_training_packages.sql` (`orders`, `customers`, `order_events`, `webhook_events`, `catalog_items`, `promo_codes`, `member_passkeys`, `webauthn_challenges`, `training_packages`, `training_enrollments`). Apply `0015_training_packages.sql` before enabling the Steadwell Academy training add-on.

### HeartBadge Connect, Customer Orders & Admin Console

- **Members:** Click **Connect** in the top navigation to pair with HeartBadge (QR scan, HeartDash approval link, 8-character HeartCode, shop passkey, or Proof of Pulse OIDC). Orders placed while signed in appear automatically under **My Orders** (`/#orders`), and earlier guest orders can be linked by order number + checkout email. Members can track packages, upload pending Sight prescriptions, add delivery notes, or request holds before shipment.
- **Admin console (`/admin`):** Restricted to HeartBadge members listed in `ADMIN_HEARTBADGE_USERS` (`tank`, `aipros`, `joinwamb`), enforced server-side on every `/api/admin/*` route via signed `HttpOnly` HeartBadge cookies (with dynamic HeartBadge handle-to-`memberRef` resolution and `ADMIN_API_TOKEN` kept as an optional break-glass/CLI fallback).

### Required secrets (set in Cloudflare Pages dashboard, never in Git)

- `STRIPE_SECRET_KEY` — supports `sk_test_...` for end-to-end verification (uses dynamic `price_data`) and `sk_live_...` for live checkout (uses confirmed Stripe Price IDs in `functions/_lib/catalog.mjs`).
- `STRIPE_WEBHOOK_SECRET` — signing secret for `/api/stripe/webhook` (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `invoice.payment_succeeded`, `charge.dispute.created`).
- `HEARTBADGE_RP_KEY` — HeartBadge Relying Party key for `/api/rp/heartcode/*` (enables QR Pair, 8-character HeartCodes, and WebAuthn passkeys on `shop.steadwell.solutions`).
- `HEARTBADGE_SESSION_SECRET` — HMAC secret signing `HttpOnly` HeartBadge session cookies (`__Host-steadwell_hb`).
- `HEARTBADGE_OIDC_CLIENT_ID` & `HEARTBADGE_OIDC_CLIENT_SECRET` — optional; enables one-click **Continue with HeartBadge** OIDC sign-in.
- `ADMIN_API_TOKEN` — optional break-glass/CLI fallback token for `/api/admin/*`.

### Non-secret variables (`wrangler.jsonc`)

- `SITE_URL` — fallback canonical origin (`https://shop.steadwell.solutions` in production)
- `HEARTBADGE_API_BASE` — `https://heartbadge.com`
- `HEARTBADGE_RP_ID` — `steadwell-shop`
- `ADMIN_HEARTBADGE_USERS` — comma-separated HeartBadge admin handles or `memberRef`s (e.g. `tank,aipros,joinwamb`)
- `ALLOWED_SHIPPING_COUNTRIES` — `US`
- `FLAT_SHIPPING_THRESHOLD_CENTS` — `29900` (orders strictly over `$299.00` pay flat-rate shipping; `$299.00` and under ship free)
- `FLAT_SHIPPING_AMOUNT_CENTS` — `4900` (`$49.00` flat-rate US shipping using Stripe shipping tax code `txcd_92010001`, `tax_behavior: exclusive`)
- `STRIPE_TAX_CODE` — `txcd_10000000` (Stripe Tax `automatic_tax: { enabled: true }`, default `exclusive`)
- `TRAINING_TAX_CODE` — optional; overrides the Steadwell Academy training line-item tax code (default `txcd_20060045`)

## Commerce status

- **Live-ready SKUs:** CoRA TH-01 ($499), Steadwell Sight: Halo Edition ($499 — open-source Brilliant Labs Halo customized with Alif B1 MCU/NPU, 640×480 camera & optional in-store custom cut Halo lenses shipped fitted in 1 package), Steadwell Sound Pocket ($249 — screenless Ø 36 mm audio wearable built on XIAO nRF52840 Sense + Zephyr/OpenPendant, offline microSD, USB-C, 95A TPU acoustic seal, magnetic lapel clip & pendant loop), Steadwell Bluetooth Mic ($35 — optional add-on on all packages), Local Trellis (included on-device brain), Steadwell Access Private Cloud ($6.99/mo or $69.99/yr Stripe subscription), VITA Edge ($2,499), VITA Studio ($4,199), Foundry GX1 ($4,299), Steadwell Pocket ($499), Creator Pack ($299).
- **Coupon codes:** Each priced product supports product-scoped coupon codes (starting with `FOUNDER37` on CoRA TH-01: $200 off, reducing $499 → $299, synced with Stripe coupon `itUWBWUl` / promotion code `promo_1UqLBOEXI0uHuSUF2pQXbLHG`). Manage or create new product codes in `/admin` → **Promo codes**.
- **HeartBadge sponsorship:** Remains a client-side preview in this release; self-pay Stripe Checkout is live on `steadwell-shop-v3` with `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` configured.
- **Steadwell Academy:** Free self-guided Open Campus (HeartBadge Wallet Academy, MIT 6.186 MASLab robotics, Starter Playbooks) and live **Workshop ($500)** / **Studio ($1,000)** cohorts are hosted at [`https://steadwell.solutions/start`](https://steadwell.solutions/start) with live Stripe Tax (`txcd_20060045`) and webhook receipts.
- **Steadwell Academy training add-on (in-shop):** Workshop ($500) or Studio ($1,000) can be attached to any Steadwellian (Build → Accessories) or RoboParty RP1 / RP1 Pro (Training tab) order — one package per order, priced server-side in `training_packages` and taxed as training (`TRAINING_TAX_CODE`, default `txcd_20060045`). Seats are **limited and first come, first served**: a seat is atomically reserved in D1 (`training_enrollments`, status `held`) when the Stripe Checkout session is created, confirmed (`enrolled`) by `checkout.session.completed` once payment settles, and released back to inventory if the session expires, payment fails, or the order is fully refunded before completion. Seats remaining are published on `/api/catalog` (`training.packages`) and shown live in the build flow. When an admin marks the cohort complete in `/admin` → order drawer (**Mark training complete**), the buyer is awarded the **Steadwell Heart Badge** — a deterministic `SW-HB-…` credential with a `sha256:` receipt that appears in **My Orders** (`/#orders`) and the admin drawer. Completed trainings keep their seat and badge. Adjust cohort size with `UPDATE training_packages SET seats_total = …` in D1.
- **Robotics (For Sale Now):** Open-source **RoboParty Roboto 01 (`RP1` starting at $45,000 · `RP1 Pro` starting at $55,000)** with real-time 3D customization (two-tone armor & ROMOMO joint livery, Simple 0-DoF / OLED Screen 2-DoF / VLA Perception 2-DoF heads, 5-finger RP Hands & parallel grippers, Party OS + CoRA/Keystone stacks, 1–5 unit mixed fleet discounts) and three live checkout paths: $2,500/unit Stripe build-slot reservation deposit, full turnkey Stripe Checkout, and D1-backed institutional PO/wire quotations (`/api/robotics/inquiry`).

## Shareable product links

Every product has a clean, static URL at `/products/<slug>` (canonical slug = SKU), handled by `functions/products/[slug].js`:

| Product | Link |
| --- | --- |
| CoRA TH-01 | `/products/cora-th-01` |
| Steadwell Sight | `/products/steadwell-sight` |
| Steadwell Sound Pocket | `/products/steadwell-sound` |
| Local Trellis | `/products/local-trellis` |
| Steadwell Access | `/products/steadwell-access` |
| VITA Edge / VITA Studio / Foundry GX1 | `/products/vita-edge` · `/products/vita-studio` · `/products/foundry-gx1` |
| Bluetooth Mic / Pocket / Creator Pack / QUACK | `/products/steadwell-mic` · `/products/steadwell-pocket` · `/products/model-pack-creator` · `/products/quack` |
| Roboto 01 RP1 / RP1 Pro | `/products/roboparty-rp1` · `/products/roboparty-rp1-pro` |
| Steadwell Academy Workshop / Studio | `/products/steadwell-training-workshop` · `/products/steadwell-training-studio` |

- `/products/<slug>` 302-redirects to `/?product=<canonical-slug>` while preserving `ref`, `utm_*` and other query params, so ambassador links like `/products/steadwell-sight?ref=anna` keep attribution. Unknown slugs fall back to the `/products/` directory.
- The storefront reads `?product=` on load (`dist/product-links.mjs` + `app.mjs`): Steadwellian links pre-select the product and open the matching Build group (Pocket/Creator Pack auto-enable their required VITA brain), robotics links open the RP1/RP1 Pro 3D configurator, and training links open the Training tab spotlighting the package. Aliases like `?product=sight`, `?product=rp1`, `?product=workshop` resolve and are canonicalized in the URL bar.
- `dist/products/index.html` is a static, crawlable directory of every product link (reusing the legal shell); `dist/robots.txt` and `dist/sitemap.xml` list the directory and every product URL.
- Product specs modals and the Robotics build/review screens include **Copy product link**. `products` is reserved in `functions/[handle].js` so it is never treated as an ambassador handle.

## Steadwell Ambassador dashboard

`/ambassador/` uses HeartBadge Connect. Visitors can see current rates, use the
calculator and view a separate earnings example. Members get referral links, a
downloadable QR code, sales history, sharing tools and their agreement receipt.
The storefront member hub (`/#orders`) links to the same dashboard.

The public catalog comes from `GET /api/ambassador/registry`. The dashboard reads
`GET /api/member/ambassador` and posts agreement acceptance and username updates
to the same route. The server derives the member reference from the shop session.
The credited total represents commissions already credited or settled.

### Heartdash integration

Heartdash lists product commissions under **Programs → Steadwell Ambassador**
at `/programs/steadwell-ambassador`. Membership referral rewards stay separate.
After authenticating the member, Heartdash resolves the active shop connection
and calls `POST /api/ambassador/heartdash` with the shop-scoped `memberRef`.
The endpoint returns a read-only summary using the same sales and agreement
records as the shop dashboard.

Set a dedicated random `STEADWELL_DASHBOARD_READ_KEY` (at least 32 random
bytes encoded as text) as a production secret on both Pages projects.
Without it, the endpoint rejects all requests. Keep it separate from the
shop session secret, admin token and HeartBadge RP key.

### Earlier rollout notes

The following setup notes describe the initial rollout. Use the current
commission registry and `/legal/commissions/` for active product eligibility
and rates.

#### Initial product rates

| Product | Founding rate |
| --- | ---: |
| Full-price CoRA TH-01 | 25% |
| Steadwell Sound Pocket | 25% |
| Steadwell Sight | 10% |
| Steadwell Access | 25% for the first 12 billing months |
| Other explicitly margin-approved retail SKUs | 25% |
| Robotics | Excluded |

All rates are applied per eligible line item (integer cents, nearest cent), so
Sight retains its own rate in a mixed cart. Sales tax, shipping, discounted orders,
test payments, refunded orders, self-referrals, and unapproved products are excluded.
Access is eligible on a mixed physical/digital cart as well as a standalone
subscription. Monthly Access pays $1.75 per qualifying $6.99 invoice, up to 12
payments ($21.00 total); annual Access pays $17.50 on the first eligible $69.99
invoice only. Twelve months begin at the initial recurring line's billing period;
no commissions on the second year, prorations, changed subscription items or prices,
discounted/zero-dollar invoices, or off-platform payments. Rate and eligibility
are snapshotted on the initial checkout; renewals continue through that customer's
first year even if new enrollment is paused. Each renewal is keyed by invoice
and billing period; an additional cap of eleven monthly renewals prevents over-credit.

#### Launch and migration

Apply D1 migrations `0009_ambassadors.sql` and
`0010_ambassador_product_rates_access.sql` in preview and production before
enabling. Keep enrollment paused until preview testing, terms and external
payout procedures are verified.

| Variable | Setting |
| --- | --- |
| `AMBASSADOR_PROGRAM_ENABLED` | `true` opens enrollment; false/unset by default |
| `AMBASSADOR_APPROVED_SKUS` | Defaults to four confirmed SKUs: `cora-th-01,steadwell-sight,steadwell-sound,steadwell-access`. Add other margin-approved retail SKUs explicitly; empty disables all |
| `AMBASSADOR_PROMO_RATE_BPS` | `2500` (25%) |
| `AMBASSADOR_SIGHT_RATE_BPS` | `1000` (10%) |
| `AMBASSADOR_STANDARD_RATE_BPS` | Default 0 pauses new attribution after the founding window; configure future approved rate separately |

Founding window: checkout started Dec 25–31, 2026, America/New_York (ends
2027-01-01 05:00 UTC). A qualifying Access subscription retains its snapshotted
rate for its first twelve billing months, regardless of later campaign settings.
Referral codes are opaque; the last valid link in the current tab session applies.

#### Stripe and review setup

In the existing Stripe webhook destination add **`invoice.payment_succeeded`**
and **`charge.dispute.created`**, retaining Checkout and `charge.refunded` events.
Subscription Checkout uses the signed session's subscription and first invoice
IDs. Invoice payment reconciliation reads Stripe invoice/payment intent objects
(and the invoice payments list on newer API versions), verifies a live USD cash
payment and links the first PaymentIntent for refund handling. Renewals are issued
only on `subscription_cycle` invoices belonging to the original Access subscription.
If an initial invoice cannot be verified, its commission stays on hold; use
**Verify payment** in the admin tab to retry. Failed renewal lookups return 503
so Stripe can retry; monitor delivery failures in Stripe.

Physical or mixed orders require delivery; Access-only and renewal entries require
a verified payment, not shipping. All entries require a 14-day payment hold and
admin review. Refunds and disputes invalidate unpaid commissions; a completed
settlement is flagged for manual adjustment. Access invoices are rechecked via
Stripe before approval and recording settlement. Guest buyer identity, chargebacks
and other unusual payment cases require manual review; no automatic payout is made.
Test with Stripe test data/preview before enabling live enrollment; the program
itself only accrues for live-mode orders.
