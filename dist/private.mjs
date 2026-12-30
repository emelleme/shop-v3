import { icon } from './icons.mjs';
import {
  CAMPAIGN_SNAPSHOT,
  COMMUNITY_MILESTONES,
  CROWDFUNDING_DISCLOSURES,
  ECOSYSTEM_STACK,
  EXTERNAL_CROWDFUNDING_LISTING,
  HARDWARE_LIMITATIONS,
  LAUNCH_SEQUENCE,
  LIBREM_5_V2_SPECS,
  PERFORMANCE_TARGETS,
  PRIVATE_FAMILY,
  PRIVATE_ROUTES,
  PURISM_CAMPAIGN_URL,
  RISCV_ARCHITECTURE_LAYERS,
  computeCommunityPlan,
} from './private-model.mjs';

const SUBROUTE_MAP = {
  '#private': 'overview',
  '#private/': 'overview',
  '#private/purism': 'purism',
  '#private/freedom': 'freedom',
  '#private/developers': 'developers',
  '#private/roadmap': 'roadmap',
};

const ROUTE_TITLES = {
  overview: 'Steadwell Private™ · Your device. Your intelligence. Your world.',
  purism: 'Purism Librem 5 v2 × Steadwell Private · Steadwell Solutions',
  freedom: '100 Hearts for Freedom · Steadwell Private',
  developers: 'RISC-V & PureOS Initiative · Steadwell Private',
  roadmap: 'Steadwell Private Launch Roadmap · Steadwell Solutions',
};

function usd(n) {
  return '$' + Number(n || 0).toLocaleString('en-US');
}

export function privateSubrouteFromHash(hash = location.hash) {
  const clean = String(hash || '').toLowerCase();
  if (Object.hasOwn(SUBROUTE_MAP, clean)) return SUBROUTE_MAP[clean];
  if (clean.startsWith('#private/')) return 'overview';
  return null;
}

export function initPrivate({ esc, toast, getHeartBadge }) {
  const root = document.getElementById('privateApp');
  if (!root) return { sync() {}, open() {}, subroute: () => null };

  let activeTile = 'cora';
  let killSwitches = { modem: true, wifiBt: true, camMic: true };
  let plannerOrders = CAMPAIGN_SNAPSHOT.communityGoalOrders;
  let community = {
    goalOrders: CAMPAIGN_SNAPSHOT.communityGoalOrders,
    supportersCount: 0,
    totalUnitsPledged: 0,
    orderedOnPurismCount: 0,
    orderedOnPurismUnits: 0,
    progressPct: 0,
  };
  let communityLoaded = false;
  let pledgeBusy = false;
  let pledgeResult = null;
  let pledgeError = '';

  async function loadCommunityStats() {
    try {
      const res = await fetch('/api/private/pledge', { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.community) {
        community = data.community;
        communityLoaded = true;
        if (!root.hidden && privateSubrouteFromHash() === 'freedom') render();
      }
    } catch {}
  }

  function phoneMockupHtml() {
    const tiles = ECOSYSTEM_STACK.slice(0, 6);
    const active = tiles.find((t) => t.id === activeTile) || tiles[0];
    const airGapped = !killSwitches.modem && !killSwitches.wifiBt;
    const statusTitle = airGapped
      ? 'Air-gapped · Local inference active'
      : 'Local inference active';
    const statusSub = airGapped
      ? 'All radios physically off · CoRA + Trellis offline'
      : !killSwitches.camMic
        ? 'Camera & mic severed · Network optional'
        : 'Network optional';

    const switchBtn = (key, label) => {
      const on = killSwitches[key];
      return `<button type="button" class="pv-switch" data-pv-switch="${key}" aria-pressed="${on}">
        <span class="pv-switch-nub" aria-hidden="true"></span>
        <span class="pv-switch-lbl">${esc(label)}<em>${on ? 'ON' : 'OFF (HW)'}</em></span>
      </button>`;
    };

    return `<div class="pv-device-wrap">
      <div class="pv-phone-stage">
        <div class="pv-phone" aria-label="Steadwell Private Mobile interface concept">
          <div class="pv-phone-ear" aria-hidden="true"></div>
          <div class="pv-screen">
            <div class="pv-screen-brand">STEADWELL PRIVATE</div>
            <div class="pv-screen-heart" aria-hidden="true">${icon('heart', 22)}</div>
            <div class="pv-screen-greet">
              <b>Good morning.</b>
              <small>Your intelligence is with you.</small>
            </div>
            <div class="pv-app-grid" role="group" aria-label="Steadwell Private core apps">
              ${tiles
                .map(
                  (t) => `<button type="button" class="pv-app-tile" data-pv-tile="${t.id}" aria-pressed="${t.id === active.id}">
                    <span class="pv-app-badge">${esc(t.badge)}</span>
                    <b>${esc(t.name)}</b>
                    <small>${esc(t.caption)}</small>
                  </button>`
                )
                .join('')}
            </div>
            <div class="pv-screen-detail">
              <b>${esc(active.name)}:</b> ${esc(active.role)}.
            </div>
            <div class="pv-status-pill ${airGapped ? 'is-airgap' : ''}" role="status">
              <span class="pv-status-dot" aria-hidden="true"></span>
              <span><b>${esc(statusTitle)}</b><br>${esc(statusSub)}</span>
            </div>
          </div>
          <div class="pv-phone-homebar" aria-hidden="true"></div>
        </div>
        <div class="pv-switches" role="group" aria-label="Simulated physical hardware kill switches">
          ${switchBtn('modem', 'Cellular')}
          ${switchBtn('wifiBt', 'Wi-Fi / BT')}
          ${switchBtn('camMic', 'Cam / Mic')}
        </div>
      </div>
      <p class="pv-device-caption">Interactive concept · Flip the physical kill switches on the right bezel to test air-gapped CoRA &amp; Trellis operation. Hardware inspired by Purism Librem 5 v2.</p>
    </div>`;
  }

  function subnavHtml(current) {
    return `<nav class="pv-subnav" aria-label="Steadwell Private sections">
      <div class="pv-tabs">
        ${PRIVATE_ROUTES.map(
          (r) => `<a class="pv-tab" href="${r.hash}" data-pv-nav="${r.hash}" ${
            current === r.id ? 'aria-current="page"' : ''
          }>${esc(r.shortLabel)}</a>`
        ).join('')}
      </div>
      <a class="pv-subnav-cta" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">
        Back Librem 5 v2 on Purism ${icon('ext', 14)}
      </a>
    </nav>`;
  }

  function overviewHtml() {
    return `<section class="pv-hero">
      <div>
        <div class="pv-kicker">${icon('shield', 16)} Steadwell Private™ <span class="pv-pill">Librem 5 v2 × Steadwell</span></div>
        <h1 id="private-title" tabindex="-1">Your device. Your intelligence. <span>Your world.</span></h1>
        <p class="pv-lede">
          Steadwell Private is our ultra-secure, privacy-preserving hardware and intelligence line.
          Purism builds the sovereign hardware foundation; Steadwell brings the local-first intelligence ecosystem to life.
        </p>
        <p class="pv-motto">The internet is a feature, not a requirement.</p>
        <div class="pv-actions">
          <a class="pv-btn emerald" href="#private/freedom" data-pv-nav="#private/freedom">${icon('heart', 16)} Join 100 Hearts for Freedom</a>
          <a class="pv-btn primary" href="#private/purism" data-pv-nav="#private/purism">Explore Librem 5 v2 Specs ${icon('arrow', 16)}</a>
          <a class="pv-btn secondary" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Official Purism Campaign ${icon('ext', 15)}</a>
        </div>
      </div>
      ${phoneMockupHtml()}
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Product family</div>
          <h2>The Steadwell Private collection</h2>
          <p class="pv-section-sub">A full line of sovereign hardware targets — anchored by Librem 5 v2 as our proposed flagship mobile development target.</p>
        </div>
        <span class="pv-pill is-warn">Proposed collection · Partnership with Purism not yet confirmed</span>
      </div>
      <div class="pv-grid-3">
        ${PRIVATE_FAMILY.map(
          (item) => `<article class="pv-card">
            <div class="pv-card-top">
              <h3>${esc(item.name)}</h3>
              <span class="pv-pill">${esc(item.status)}</span>
            </div>
            <p class="pv-card-purpose">${esc(item.purpose)}</p>
            <p>${esc(item.detail)}</p>
          </article>`
        ).join('')}
      </div>
      <div class="pv-callout">
        <b>Accessibility commitment:</b> Our existing affordable Steadwell terminals remain a core priority. Privacy and personal intelligence should never be available exclusively to people who can afford a $1,599 smartphone.
      </div>
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Steadwell terminal stack</div>
          <h2>What makes it a Steadwell terminal?</h2>
          <p class="pv-section-sub">Physically disconnect your phone from every external network and still converse with CoRA, search your Trellis, organize contacts, and work with your personal knowledge. When you choose to reconnect, Swarm extends your intelligence through your own private Steadwell infrastructure.</p>
        </div>
      </div>
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead><tr><th>Technology</th><th>Role on Steadwell Private</th></tr></thead>
          <tbody>
            ${ECOSYSTEM_STACK.map(
              (row) => `<tr><td>${esc(row.name)}</td><td>${esc(row.role)}</td></tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Deep dive</div>
          <h2>Explore the initiative</h2>
        </div>
      </div>
      <div class="pv-grid-2">
        <article class="pv-card">
          <h3>Purism × Librem 5 v2 Hardware</h3>
          <p>SpacemiT K3 eight-core RISC-V, 8 GB RAM, 128 GB storage, PureOS GNU/Linux, physical kill switches, and honest hardware limitations.</p>
          <div><a class="pv-btn secondary" href="#private/purism" data-pv-nav="#private/purism">Inspect specs &amp; campaign status ${icon('arrow', 15)}</a></div>
        </article>
        <article class="pv-card">
          <h3>100 Hearts for Freedom</h3>
          <p>Help Purism secure 100 additional orders ($159,900 direct contribution) ahead of the Feb 15, 2027 campaign deadline.</p>
          <div><a class="pv-btn secondary" href="#private/freedom" data-pv-nav="#private/freedom">Open campaign planner ${icon('arrow', 15)}</a></div>
        </article>
        <article class="pv-card">
          <h3>RISC-V &amp; PureOS Engineering</h3>
          <p>Six-layer native RISC-V inference architecture with zero browser, Node.js, or Python overhead in production.</p>
          <div><a class="pv-btn secondary" href="#private/developers" data-pv-nav="#private/developers">View architecture &amp; targets ${icon('arrow', 15)}</a></div>
        </article>
        <article class="pv-card">
          <h3>Transparent Launch Sequence</h3>
          <p>Proposed milestones from December 2026 community launch through Q1–Q4 2027 engineering and 2028 commercial targets.</p>
          <div><a class="pv-btn secondary" href="#private/roadmap" data-pv-nav="#private/roadmap">Review launch roadmap ${icon('arrow', 15)}</a></div>
        </article>
      </div>
    </section>`;
  }

  function purismHtml() {
    const s = CAMPAIGN_SNAPSHOT;
    return `<section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">${icon('phone', 16)} External Crowdfunding · Purism</div>
          <h1 id="private-title" tabindex="-1" style="margin:6px 0 0;font-size:clamp(1.85rem,3vw,2.65rem);letter-spacing:-.04em">Librem 5 v2 × Steadwell Private</h1>
          <p class="pv-section-sub">Eight-core RISC-V · PureOS GNU/Linux · 8 GB RAM · Physical hardware kill switches. Backed directly through Purism’s official crowdfunding campaign.</p>
        </div>
        <div class="pv-actions">
          <a class="pv-btn emerald" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Order directly on puri.sm ($1,599) ${icon('ext', 15)}</a>
          <a class="pv-btn secondary" href="#private/freedom" data-pv-nav="#private/freedom">Log 100 Hearts Support</a>
        </div>
      </div>

      <div class="pv-metrics">
        <div class="pv-metric">
          <small>Campaign progress</small>
          <strong>${s.currentOrders} / ${s.goalOrders.toLocaleString('en-US')}</strong>
          <span>${s.percentFunded}% funded as of ${esc(s.asOfLabel)}</span>
        </div>
        <div class="pv-metric">
          <small>Remaining orders</small>
          <strong>${s.remainingOrders.toLocaleString('en-US')}</strong>
          <span>~${s.ordersPerDayNeeded} orders/day needed</span>
        </div>
        <div class="pv-metric">
          <small>Campaign deadline</small>
          <strong>${esc(s.deadlineLabel)}</strong>
          <span>${s.daysRemaining} days remaining</span>
        </div>
        <div class="pv-metric">
          <small>Campaign price</small>
          <strong>${usd(s.unitPriceUsd)}</strong>
          <span>Payment plan available · Est. ${esc(s.targetDelivery)}</span>
        </div>
      </div>

      <div class="pv-progress-bar" role="progressbar" aria-valuenow="${s.percentFunded}" aria-valuemin="0" aria-valuemax="100" aria-label="Purism Librem 5 v2 campaign progress">
        <div class="pv-progress-fill" style="width:${s.percentFunded}%"></div>
      </div>
      <p class="pv-section-sub" style="margin-top:6px;font-size:.85rem">Source: Purism’s official campaign as of ${esc(s.asOfLabel)}. Production delivery (${esc(s.targetDelivery)}) is projected, not guaranteed.</p>
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Announced specifications</div>
          <h2>Why this hardware matters</h2>
          <p class="pv-section-sub">The combination of RISC-V, removable storage, physical privacy controls, and native GNU/Linux lets us build Flat Inference and Steadwell Swarm without fundamental dependence on Android or iOS.</p>
        </div>
      </div>
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead><tr><th>Component</th><th>Announced specification</th></tr></thead>
          <tbody>
            ${LIBREM_5_V2_SPECS.map(
              (row) => `<tr><td>${esc(row.component)}</td><td>${esc(row.spec)}</td></tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Engineering transparency</div>
          <h2>Important hardware limitations to account for</h2>
        </div>
      </div>
      <ul class="pv-list">
        ${HARDWARE_LIMITATIONS.map((item) => `<li>${esc(item)}</li>`).join('')}
      </ul>
      <div class="pv-callout is-warn">
        <b>Non-custodial crowdfunding disclosure:</b>
        <ul class="pv-list" style="margin-top:8px">
          ${CROWDFUNDING_DISCLOSURES.map((d) => `<li>${esc(d)}</li>`).join('')}
        </ul>
      </div>
      <pre class="pv-code" aria-label="External crowdfunding catalog classification">${esc(
        JSON.stringify(
          {
            type: EXTERNAL_CROWDFUNDING_LISTING.type,
            manufacturer: EXTERNAL_CROWDFUNDING_LISTING.manufacturer,
            product: EXTERNAL_CROWDFUNDING_LISTING.product,
            price: EXTERNAL_CROWDFUNDING_LISTING.price,
            currency: EXTERNAL_CROWDFUNDING_LISTING.currency,
            checkout: EXTERNAL_CROWDFUNDING_LISTING.checkout,
            deliveryGuaranteed: EXTERNAL_CROWDFUNDING_LISTING.deliveryGuaranteed,
            refundable: EXTERNAL_CROWDFUNDING_LISTING.refundable,
            ambassadorCommission: EXTERNAL_CROWDFUNDING_LISTING.ambassadorCommission,
            partnershipStatus: EXTERNAL_CROWDFUNDING_LISTING.partnershipStatus,
          },
          null,
          2
        )
      )}</pre>
    </section>`;
  }

  function freedomHtml() {
    const plan = computeCommunityPlan(plannerOrders);
    const hbSnap = typeof getHeartBadge === 'function' ? getHeartBadge() : null;
    const defaultHandle = hbSnap?.session?.handle || hbSnap?.session?.displayId || '';

    return `<section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">${icon('heart', 16)} Community Campaign</div>
          <h1 id="private-title" tabindex="-1" style="margin:6px 0 0;font-size:clamp(1.85rem,3vw,2.65rem);letter-spacing:-.04em">100 Hearts for Freedom</h1>
          <p class="pv-section-sub">Bringing together Steadwellians, HeartBadge members, open-source developers, and privacy advocates to help Purism secure 100 additional Librem 5 v2 campaign orders.</p>
        </div>
        <a class="pv-btn emerald" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Back directly on puri.sm ${icon('ext', 15)}</a>
      </div>

      <div class="pv-planner">
        <h3>Steadwell community campaign planner</h3>
        <p>Drag to model community order targets across the remaining ${CAMPAIGN_SNAPSHOT.daysRemaining} days before ${esc(CAMPAIGN_SNAPSHOT.deadlineLabel)}.</p>
        <div class="pv-slider-row">
          <div class="pv-slider-head">
            <span>Community order target</span>
            <strong id="pv-plan-orders">${plan.orders.toLocaleString('en-US')} orders</strong>
          </div>
          <input id="pv-plan-slider" class="pv-slider" type="range" min="25" max="1000" step="25" value="${plan.orders}" aria-label="Community order target">
          <div class="pv-slider-marks"><span>25</span><span>100 (target)</span><span>250</span><span>500</span><span>1,000</span></div>
        </div>
        <div class="pv-planner-stats">
          <div class="pv-planner-stat">
            <small>Potential direct campaign contributions</small>
            <strong id="pv-plan-usd">${usd(plan.directContributionUsd)}</strong>
          </div>
          <div class="pv-planner-stat">
            <small>Share of Purism’s 2,500-order goal</small>
            <strong id="pv-plan-share">${plan.shareOfPurismGoalPct}%</strong>
          </div>
          <div class="pv-planner-stat">
            <small>Daily community target</small>
            <strong id="pv-plan-daily">${plan.dailyCommunityTarget} orders / day</strong>
          </div>
        </div>
        <p style="margin-top:12px;font-size:.78rem;color:#9eb8a7">Illustrative projections assuming fully funded $1,599 device pledges directly on puri.sm, excluding fees and extras.</p>
      </div>

      <div class="pv-grid-2">
        <div>
          <h3 style="margin:0 0 10px;font-size:1.1rem">Community milestones</h3>
          <div class="pv-table-wrap">
            <table class="pv-table">
              <thead><tr><th>Community milestone</th><th>Campaign contribution</th></tr></thead>
              <tbody>
                ${COMMUNITY_MILESTONES.map(
                  (m) => `<tr class="${m.supporters === 100 ? 'is-highlight' : ''}">
                    <td>${m.supporters.toLocaleString('en-US')} supporters${m.supporters === 100 ? ' · Goal' : ''}</td>
                    <td>${usd(m.contributionUsd)}</td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </div>
          <div class="pv-callout" style="margin-top:14px">
            <b>Commemorative Freedom Heart credential:</b> We plan to recognize verified campaign supporters with a commemorative Freedom Heart credential through HeartBadge — with no financial rewards promised and no paid membership required.
          </div>
        </div>

        <div class="pv-card" style="background:#fff">
          <div class="pv-card-top">
            <h3>Log your support (non-custodial)</h3>
            <span class="pv-pill">${community.totalUnitsPledged} / ${community.goalOrders} logged</span>
          </div>
          <p>Count your pledge toward our 100 Hearts for Freedom community tally. <b>Zero payment is collected here</b> — complete your actual order directly on <a href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">puri.sm</a>.</p>
          <div class="pv-progress-bar" aria-label="100 Hearts community tally">
            <div class="pv-progress-fill" style="width:${community.progressPct}%"></div>
          </div>
          <form id="pv-pledge-form" class="pv-form">
            <div class="pv-form-row">
              <div class="pv-field">
                <label for="pv-handle">HeartBadge username (optional)</label>
                <input id="pv-handle" name="handle" type="text" placeholder="@yourname" value="${esc(defaultHandle)}" autocomplete="username">
              </div>
              <div class="pv-field">
                <label for="pv-email">Email (optional)</label>
                <input id="pv-email" name="email" type="email" placeholder="you@domain.com" autocomplete="email">
              </div>
            </div>
            <div class="pv-form-row">
              <div class="pv-field">
                <label for="pv-status">Campaign status</label>
                <select id="pv-status" name="status">
                  <option value="pledged_intent">Planning to back on puri.sm</option>
                  <option value="ordered_on_purism">Already backed Librem 5 v2 on puri.sm</option>
                </select>
              </div>
              <div class="pv-field">
                <label for="pv-units">Librem 5 v2 units</label>
                <input id="pv-units" name="units" type="number" min="1" max="20" value="1">
              </div>
            </div>
            <div class="pv-field">
              <label for="pv-note">Optional note for the community</label>
              <textarea id="pv-note" name="note" placeholder="Why sovereign RISC-V hardware matters to you (optional)"></textarea>
            </div>
            <label class="pv-check">
              <input id="pv-ack" name="purismAcknowledged" type="checkbox" required>
              <span>I understand all Librem 5 v2 payments go directly to Purism on puri.sm, contributions are non-refundable, delivery is not guaranteed, Steadwell’s retail return policy does not apply, and Freedom Heart recognition carries no financial reward.</span>
            </label>
            ${pledgeError ? `<p style="color:#a4362f;font-weight:700;margin:0;font-size:.86rem">${esc(pledgeError)}</p>` : ''}
            ${pledgeResult ? `<div class="pv-callout" style="margin-top:0">${esc(pledgeResult)}</div>` : ''}
            <button type="submit" class="pv-btn primary" ${pledgeBusy ? 'disabled' : ''}>
              ${pledgeBusy ? 'Saving support…' : 'Record non-custodial support'}
            </button>
          </form>
        </div>
      </div>

      <div class="pv-callout is-warn">
        <b>Important crowdfunding disclosures:</b> Purism explicitly states that campaign contributions are <b>non-refundable</b> and delivery is <b>not guaranteed</b>. This is a rolling campaign, meaning development funds may be spent before the 2,500-order target is reached. Steadwell’s standard 30-day retail return policy and ambassador commission program do not apply to these pledges.
      </div>
    </section>`;
  }

  function developersHtml() {
    return `<section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">${icon('chip', 16)} Engineering Initiative</div>
          <h1 id="private-title" tabindex="-1" style="margin:6px 0 0;font-size:clamp(1.85rem,3vw,2.65rem);letter-spacing:-.04em">RISC-V &amp; PureOS Engineering</h1>
          <p class="pv-section-sub">Our first engineering objective is a native RISC-V inference runtime that requires zero browser, Node.js, or Python in production — keeping PureOS intact for device management, communications, and drivers.</p>
        </div>
        <span class="pv-pill">Native RISC-V executable · Flat Inference</span>
      </div>

      <h3 style="margin:0 0 12px;font-size:1.1rem">Proposed six-layer software architecture</h3>
      <div class="pv-stack">
        ${RISCV_ARCHITECTURE_LAYERS.map(
          (layer) => `<div class="pv-layer">
            <span class="pv-layer-num">${esc(layer.level)}</span>
            <div>
              <b>${esc(layer.name)}</b>
              <span>${esc(layer.detail)}</span>
            </div>
          </div>`
        ).join('')}
      </div>
      <div class="pv-callout">
        <b>Start today on open RISC-V hardware:</b> We are beginning development on existing RISC-V evaluation boards and Linux environments immediately rather than waiting until 2028, contributing upstream wherever possible on drivers, power management, and local inference kernels.
      </div>
    </section>

    <section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">Proposed performance targets</div>
          <h2>Lightweight runtime &amp; memory envelope</h2>
          <p class="pv-section-sub">These are engineering goals for our RISC-V runtime initiative — <b>not measured Librem 5 v2 benchmarks</b>.</p>
        </div>
        <span class="pv-pill is-warn">Engineering goals · Not measured benchmarks</span>
      </div>
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead><tr><th>Capability</th><th>Initial target</th></tr></thead>
          <tbody>
            ${PERFORMANCE_TARGETS.map(
              (row) => `<tr><td>${esc(row.capability)}</td><td>${esc(row.target)}</td></tr>`
            ).join('')}
          </tbody>
        </table>
      </div>
    </section>`;
  }

  function roadmapHtml() {
    return `<section class="pv-section">
      <div class="pv-section-head">
        <div>
          <div class="pv-kicker">${icon('clock', 16)} Proposed Launch Sequence</div>
          <h1 id="private-title" tabindex="-1" style="margin:6px 0 0;font-size:clamp(1.85rem,3vw,2.65rem);letter-spacing:-.04em">Transparent Engineering &amp; Campaign Roadmap</h1>
          <p class="pv-section-sub">How we intend to support Purism’s Librem 5 v2 campaign while developing native RISC-V intelligence in parallel.</p>
        </div>
        <span class="pv-pill is-warn">Proposed milestones · Unconfirmed partnership</span>
      </div>

      <div class="pv-roadmap">
        ${LAUNCH_SEQUENCE.map(
          (step) => `<article class="pv-step">
            <div class="pv-step-when">${esc(step.window)}</div>
            <div>
              <h3>${esc(step.title)}</h3>
              <p>${esc(step.detail)}</p>
            </div>
          </article>`
        ).join('')}
      </div>

      <div class="pv-callout is-warn">
        <b>Transparency notice:</b> These are proposed Steadwell milestones. No partnership, hardware allocation, reseller authorization, or software compatibility has been confirmed by Purism yet.
      </div>
    </section>`;
  }

  function render() {
    const sub = privateSubrouteFromHash() || 'overview';
    document.title = ROUTE_TITLES[sub] || ROUTE_TITLES.overview;
    let body = overviewHtml();
    if (sub === 'purism') body = purismHtml();
    else if (sub === 'freedom') body = freedomHtml();
    else if (sub === 'developers') body = developersHtml();
    else if (sub === 'roadmap') body = roadmapHtml();

    root.innerHTML = `<div class="pv-shell">
      ${subnavHtml(sub)}
      ${body}
      <footer class="pv-footer-band">
        <div>
          <b>Technology with a Heart. Freedom by Design.</b>
          <small>A phone that belongs to you. Intelligence that works for you. Memory that travels with you.</small>
        </div>
        <div class="pv-actions">
          <a class="pv-btn secondary" href="https://steadwell.solutions/private" target="_blank" rel="noopener">Steadwell Private Home ${icon('ext', 15)}</a>
          <a class="pv-btn emerald" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Official Purism Campaign ${icon('ext', 15)}</a>
        </div>
      </footer>
    </div>`;
  }

  root.addEventListener('click', (e) => {
    const navLink = e.target.closest('[data-pv-nav]');
    if (navLink) {
      e.preventDefault();
      const targetHash = navLink.dataset.pvNav;
      if (location.hash !== targetHash) {
        history.pushState(null, '', location.pathname + location.search + targetHash);
      }
      render();
      root.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const tileBtn = e.target.closest('[data-pv-tile]');
    if (tileBtn) {
      activeTile = tileBtn.dataset.pvTile;
      render();
      return;
    }
    const swBtn = e.target.closest('[data-pv-switch]');
    if (swBtn) {
      const k = swBtn.dataset.pvSwitch;
      killSwitches = { ...killSwitches, [k]: !killSwitches[k] };
      render();
    }
  });

  root.addEventListener('input', (e) => {
    if (e.target.id === 'pv-plan-slider') {
      plannerOrders = Number(e.target.value) || CAMPAIGN_SNAPSHOT.communityGoalOrders;
      const plan = computeCommunityPlan(plannerOrders);
      const oEl = root.querySelector('#pv-plan-orders');
      const uEl = root.querySelector('#pv-plan-usd');
      const sEl = root.querySelector('#pv-plan-share');
      const dEl = root.querySelector('#pv-plan-daily');
      if (oEl) oEl.textContent = `${plan.orders.toLocaleString('en-US')} orders`;
      if (uEl) uEl.textContent = usd(plan.directContributionUsd);
      if (sEl) sEl.textContent = `${plan.shareOfPurismGoalPct}%`;
      if (dEl) dEl.textContent = `${plan.dailyCommunityTarget} orders / day`;
    }
  });

  root.addEventListener('submit', async (e) => {
    if (e.target.id !== 'pv-pledge-form') return;
    e.preventDefault();
    if (pledgeBusy) return;
    const fd = new FormData(e.target);
    pledgeBusy = true;
    pledgeError = '';
    pledgeResult = null;
    render();
    try {
      const res = await fetch('/api/private/pledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: String(fd.get('handle') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          status: String(fd.get('status') || 'pledged_intent'),
          units: Number(fd.get('units') || 1),
          note: String(fd.get('note') || '').trim(),
          purismAcknowledged: fd.get('purismAcknowledged') === 'on',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pledgeError = data.error || 'Could not record support right now.';
      } else {
        if (data.community) community = data.community;
        pledgeResult = data.message || 'Support recorded! Complete your pledge directly on puri.sm.';
        toast?.('100 Hearts for Freedom support recorded.');
      }
    } catch {
      pledgeError = 'Network error — please try again.';
    } finally {
      pledgeBusy = false;
      render();
    }
  });

  return {
    sync() {
      const sub = privateSubrouteFromHash();
      if (!sub) return;
      render();
      if (!communityLoaded || sub === 'freedom') loadCommunityStats();
    },
    subroute: privateSubrouteFromHash,
  };
}
