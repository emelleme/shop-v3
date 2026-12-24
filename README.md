# Steadwell Shop v3

The Steadwellian and Robotics builders share a static Cloudflare Pages deployment. The main Steadwell storefront and its checkout run separately.

## Preview the builders

Use Node.js 22 or newer. The site ships with its browser dependencies, models, artwork, fonts and license files.

```sh
node --test
python3 -m http.server 4173 --directory dist
```

Open [Steadwellian](http://localhost:4173/), [Robotics](http://localhost:4173/#robotics) or [Custom Robotics](http://localhost:4173/#robotics/custom). To regenerate standard model thumbnails after a geometry change, run `node thumbnails.mjs` and review the resulting PNGs before committing.

## Deploy to Cloudflare Pages

| Setting | Value |
| --- | --- |
| Repository | emelleme/shop-v3 |
| Production branch | main |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `node --test` |
| Build output directory | `dist` |
| Custom domain | shop.steadwell.solutions |

Only the contents of `dist` are served. The test suite checks saved configurations, prices, part selection, model framing and the embedded Roo rig. The Git integration publishes a successful production build after a push to `main`. Roll back from the Pages deployment history or revert the change on GitHub.

## Commerce status

HeartBadge sign-in, sponsorship and checkout are simulations. The builder creates no live orders, sends no messages and collects no payments. Sample robotics pricing requires review before sales. No payment or membership credentials are required for this release.

Saved builds and simulated orders live in browser storage on each origin. Imported GLB models stay in the current tab until reload. The custom designer assembles illustrative models locally. Production membership and ordering require server-side authorization, catalog pricing and fulfillment integration. Keep any future credentials outside the static directory and Git history.
