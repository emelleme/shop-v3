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

const DEFAULT_STAGE_FOR_TAB = {
  overview: 'phone',
  purism: 'phone',
  freedom: 'campaign',
  developers: 'stack',
  roadmap: 'campaign',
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

export function initPrivate({ esc, toast, colors = [], getHeartBadge }) {
  const root = document.getElementById('privateApp');
  if (!root) return { sync() {}, subroute: () => null };

  const stageEl = document.getElementById('private-stage');
  const stageViewsEl = document.getElementById('pv-stage-views');
  const displayEl = document.getElementById('pv-display');
  const captionEl = document.getElementById('pv-caption');
  const colorsEl = document.getElementById('pv-colors');
  const flowEl = document.getElementById('pv-flow');
  const scrollEl = document.getElementById('pv-scroll');
  const pageEl = document.getElementById('pv-page');
  const totalEl = document.getElementById('pv-total');

  let lastSub = null;
  let stageView = 'phone';
  let stageColor = 0;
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
  let pledgeStatus = 'pledged_intent';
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
        if (!root.hidden) {
          renderStage();
          renderFooter(privateSubrouteFromHash() || 'overview');
          const pill = pageEl?.querySelector('[data-pv-tally]');
          if (pill) pill.textContent = `${community.totalUnitsPledged} / ${community.goalOrders} logged`;
        }
      }
    } catch {}
  }

  function phoneStageHtml() {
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

    return `<div class="pv-device-wrap enter">
      <div class="pv-phone-stage">
        <div class="pv-phone" aria-label="Steadwell Private Mobile interface concept">
          <div class="pv-phone-ear" aria-hidden="true"></div>
          <div class="pv-screen">
            <div class="pv-screen-brand">STEADWELL PRIVATE</div>
            <div class="pv-screen-heart" aria-hidden="true">${icon('heart', 19)}</div>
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
        <div class="pv-switches" role="group" aria-label="Physical hardware kill switches">
          ${switchBtn('modem', 'Cellular')}
          ${switchBtn('wifiBt', 'Wi-Fi / BT')}
          ${switchBtn('camMic', 'Cam / Mic')}
        </div>
      </div>
    </div>`;
  }

  function stackStageHtml() {
    return `<div class="pv-stage-board enter">
      <div class="pv-board-head">
        <b>Native RISC-V + PureOS Stack</b>
        <span class="pv-badge">Zero Browser / Node / Python</span>
      </div>
      <div class="pv-stage-layers">
        ${RISCV_ARCHITECTURE_LAYERS.map(
          (layer) => `<div class="pv-stage-layer">
            <code>${esc(layer.level)}</code>
            <div>
              <b>${esc(layer.name)}</b>
              <small>${esc(layer.detail)}</small>
            </div>
          </div>`
        ).join('')}
      </div>
    </div>`;
  }

  function campaignStageHtml() {
    const s = CAMPAIGN_SNAPSHOT;
    const plan = computeCommunityPlan(plannerOrders);
    return `<div class="pv-stage-board enter">
      <div class="pv-board-head">
        <b>Librem 5 v2 × 100 Hearts for Freedom</b>
        <span class="pv-badge">${s.daysRemaining} days left</span>
      </div>
      <div class="pv-board-metrics">
        <div class="pv-board-stat">
          <small>Purism campaign</small>
          <strong>${s.currentOrders} / ${s.goalOrders.toLocaleString('en-US')}</strong>
          <span>${s.percentFunded}% as of ${esc(s.asOfLabel)}</span>
        </div>
        <div class="pv-board-stat">
          <small>Steadwell target</small>
          <strong data-pv-stage-orders>${plan.orders.toLocaleString('en-US')} Hearts</strong>
          <span data-pv-stage-usd>${usd(plan.directContributionUsd)} (${plan.shareOfPurismGoalPct}% of goal)</span>
        </div>
        <div class="pv-board-stat">
          <small>Deadline</small>
          <strong>${esc(s.deadlineLabel)}</strong>
          <span>~${s.ordersPerDayNeeded} orders/day overall</span>
        </div>
        <div class="pv-board-stat">
          <small>Logged by community</small>
          <strong>${community.totalUnitsPledged} / ${community.goalOrders}</strong>
          <span>Non-custodial · Direct on puri.sm</span>
        </div>
      </div>
      <div>
        <div class="pv-meter" aria-label="Purism campaign progress"><div style="width:${s.percentFunded}%"></div></div>
        <small style="font-size:.75rem;color:#526357">Direct Purism crowdfunding ($1,599) · Non-refundable · Est. ${esc(s.targetDelivery)} (projected)</small>
      </div>
    </div>`;
  }

  function renderStage() {
    if (!stageEl || !displayEl || !stageViewsEl || !captionEl) return;
    stageEl.dataset.color = String(stageColor);

    const viewButtons = [
      ['phone', 'phone', 'Terminal'],
      ['stack', 'chip', 'RISC-V Stack'],
      ['campaign', 'heart', '100 Hearts'],
    ];
    stageViewsEl.innerHTML = viewButtons
      .map(
        ([id, ic, label]) =>
          `<button type="button" data-pv-view="${id}" aria-pressed="${stageView === id}">${icon(ic, 16)}${esc(label)}</button>`
      )
      .join('');

    displayEl.innerHTML =
      stageView === 'stack'
        ? stackStageHtml()
        : stageView === 'campaign'
          ? campaignStageHtml()
          : phoneStageHtml();

    captionEl.innerHTML = `<span>STEADWELL PRIVATE™ · EXTERNAL CROWDFUNDING</span>
      <strong>Purism Librem 5 v2</strong>
      <div class="stage-telemetry"><em>SpacemiT K3 RISC-V</em><em>8 GB · 128 GB</em><em>PureOS</em><em>Kill Switches</em></div>`;

    if (colorsEl && colors.length) {
      colorsEl.innerHTML = colors
        .map(
          ([name, hex], idx) =>
            `<button type="button" class="swatch" data-pv-color="${idx}" style="--color:${hex}" aria-pressed="${idx === stageColor}" aria-label="${esc(name)} studio background" title="${esc(name)} background"></button>`
        )
        .join('');
    }
  }

  function renderNav(sub) {
    if (!flowEl) return;
    flowEl.innerHTML = PRIVATE_ROUTES.map(
      (r) =>
        `<a href="${r.hash}" data-pv-nav="${r.hash}" ${sub === r.id ? 'aria-current="page"' : ''}>${esc(r.shortLabel)}</a>`
    ).join('');
  }

  function renderFooter(sub) {
    if (!totalEl) return;
    if (sub === 'freedom') {
      const plan = computeCommunityPlan(plannerOrders);
      totalEl.innerHTML = `<div class="sum" aria-live="polite">
        <small>100 Hearts Goal · ${community.totalUnitsPledged}/${community.goalOrders} logged</small>
        <strong id="pv-foot-usd">${usd(plan.directContributionUsd)}</strong>
        <span id="pv-foot-sub">${plan.orders.toLocaleString('en-US')} orders · ${plan.dailyCommunityTarget}/day · Direct on puri.sm</span>
      </div>
      <a class="primary" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Back on Purism ${icon('ext', 16)}</a>`;
      return;
    }
    if (sub === 'overview') {
      totalEl.innerHTML = `<div class="sum" aria-live="polite">
        <small>Librem 5 v2 · Purism Campaign</small>
        <strong>${usd(CAMPAIGN_SNAPSHOT.unitPriceUsd)}</strong>
        <span>225 / 2,500 orders (9%) · Ends ${esc(CAMPAIGN_SNAPSHOT.deadlineLabel)}</span>
      </div>
      <a class="primary" href="#private/freedom" data-pv-nav="#private/freedom">${icon('heart', 16)} Join 100 Hearts</a>`;
      return;
    }
    totalEl.innerHTML = `<div class="sum" aria-live="polite">
      <small>External Crowdfunding · Non-custodial</small>
      <strong>${usd(CAMPAIGN_SNAPSHOT.unitPriceUsd)}</strong>
      <span>Non-refundable · Est. ${esc(CAMPAIGN_SNAPSHOT.targetDelivery)} (projected)</span>
    </div>
    <a class="primary" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">Back on Purism ${icon('ext', 16)}</a>`;
  }

  function overviewPageHtml() {
    return `<div class="pv-eyebrow">${icon('shield', 15)} Steadwell Private™ <span class="pv-badge">Proposed Collection</span></div>
      <h1 id="private-title" tabindex="-1">Your device. Your intelligence. Your world.</h1>
      <p class="description">Steadwell Private is our ultra-secure, privacy-preserving hardware and intelligence line. Purism builds the sovereign hardware foundation; Steadwell brings the local-first intelligence ecosystem to life.</p>
      <div class="pv-quote">The internet is a feature, not a requirement.</div>

      <div class="pv-block">
        <div class="pv-block-head">
          <h2>The Steadwell Private collection</h2>
          <span class="pv-badge is-warn">Partnership proposed</span>
        </div>
        <p class="pv-sub">Librem 5 v2 is our flagship mobile development target, subject to successful hardware completion and a formal agreement with Purism.</p>
        <div class="pv-cards">
          ${PRIVATE_FAMILY.map(
            (item) => `<article class="pv-item-card">
              <div class="pv-item-top"><b>${esc(item.name)}</b><span class="pv-badge">${esc(item.status)}</span></div>
              <div class="pv-item-role">${esc(item.purpose)}</div>
              <p>${esc(item.detail)}</p>
            </article>`
          ).join('')}
        </div>
        <div class="pv-note">
          <b>Accessibility commitment:</b> Our existing affordable Steadwell terminals remain essential. Privacy and personal intelligence should never be reserved exclusively for people who can afford a $1,599 phone.
        </div>
      </div>

      <div class="pv-block">
        <div class="pv-block-head"><h2>What makes it a Steadwell terminal?</h2></div>
        <p class="pv-sub">Physically sever every external radio and still talk with CoRA, search your Trellis, and work with your personal memory. Reconnect whenever you choose to extend compute across Steadwell Swarm.</p>
        <dl class="spec-list">
          ${ECOSYSTEM_STACK.map((row) => `<div><dt>${esc(row.name)}</dt><dd>${esc(row.role)}</dd></div>`).join('')}
        </dl>
      </div>`;
  }

  function purismPageHtml() {
    const s = CAMPAIGN_SNAPSHOT;
    return `<div class="pv-eyebrow">${icon('phone', 15)} Purism Crowdfunding <span class="pv-badge">As of ${esc(s.asOfLabel)}</span></div>
      <h1 id="private-title" tabindex="-1">Purism Librem 5 v2</h1>
      <p class="description">Eight-core SpacemiT K3 RISC-V, PureOS GNU/Linux, 8 GB RAM, removable 4,500 mAh battery, and physical hardware kill switches. Backed directly on Purism’s official campaign.</p>

      <div class="spec-chips">
        <div><small>Campaign progress</small><b>${s.currentOrders} of ${s.goalOrders.toLocaleString('en-US')} (${s.percentFunded}%)</b></div>
        <div><small>Remaining orders</small><b>${s.remainingOrders.toLocaleString('en-US')} (~${s.ordersPerDayNeeded}/day)</b></div>
        <div><small>Campaign deadline</small><b>${esc(s.deadlineLabel)} (${s.daysRemaining} days)</b></div>
        <div><small>Target delivery</small><b>${esc(s.targetDelivery)} (projected)</b></div>
      </div>
      <div class="pv-meter" role="progressbar" aria-valuenow="${s.percentFunded}" aria-valuemin="0" aria-valuemax="100" aria-label="Purism campaign progress"><div style="width:${s.percentFunded}%"></div></div>
      <p class="smallrow" style="margin-top:6px">Campaign price: <b>$1,599</b> (payment plan available on puri.sm). Delivery is projected, not guaranteed.</p>

      <div class="pv-block">
        <div class="pv-block-head"><h2>Announced specifications</h2></div>
        <dl class="spec-list">
          ${LIBREM_5_V2_SPECS.map((row) => `<div><dt>${esc(row.component)}</dt><dd>${esc(row.spec)}</dd></div>`).join('')}
        </dl>
      </div>

      <div class="pv-block">
        <div class="pv-block-head"><h2>Hardware limitations to account for</h2></div>
        <ul class="pv-bullet-list">
          ${HARDWARE_LIMITATIONS.map((item) => `<li>${esc(item)}</li>`).join('')}
        </ul>
      </div>

      <div class="pv-note is-warn">
        <b>Non-custodial crowdfunding disclosures:</b>
        <ul>${CROWDFUNDING_DISCLOSURES.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      </div>

      <details class="pv-details">
        <summary>Inspect catalog isolation record (external_crowdfunding)</summary>
        <pre class="pv-code">${esc(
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
      </details>`;
  }

  function freedomPageHtml() {
    const plan = computeCommunityPlan(plannerOrders);
    const hbSnap = typeof getHeartBadge === 'function' ? getHeartBadge() : null;
    const defaultHandle = hbSnap?.session?.handle || hbSnap?.session?.displayId || '';

    return `<div class="pv-eyebrow">${icon('heart', 15)} Community Initiative <span class="pv-badge" data-pv-tally>${community.totalUnitsPledged} / ${community.goalOrders} logged</span></div>
      <h1 id="private-title" tabindex="-1">100 Hearts for Freedom</h1>
      <p class="description">Uniting Steadwellians, HeartBadge members, open-source builders, and privacy advocates to help Purism secure 100 additional Librem 5 v2 orders before ${esc(CAMPAIGN_SNAPSHOT.deadlineLabel)}.</p>

      <div class="pv-planner">
        <div class="pv-planner-top">
          <label for="pv-plan-slider"><span>Community order target</span></label>
          <strong id="pv-plan-orders">${plan.orders.toLocaleString('en-US')} orders</strong>
        </div>
        <input id="pv-plan-slider" class="pv-slider" type="range" min="25" max="1000" step="25" value="${plan.orders}" aria-label="Community order target">
        <div class="pv-slider-marks"><span>25</span><span>100 (goal)</span><span>250</span><span>500</span><span>1,000</span></div>
        <div class="pv-planner-grid">
          <div class="pv-planner-cell"><small>Direct contribution</small><strong id="pv-plan-usd">${usd(plan.directContributionUsd)}</strong></div>
          <div class="pv-planner-cell"><small>Share of Purism goal</small><strong id="pv-plan-share">${plan.shareOfPurismGoalPct}%</strong></div>
          <div class="pv-planner-cell"><small>Daily target</small><strong id="pv-plan-daily">${plan.dailyCommunityTarget} / day</strong></div>
        </div>
        <div class="pv-planner-foot">Illustrative projections assuming fully funded $1,599 device pledges directly on puri.sm, excluding fees and extras.</div>
      </div>

      <div class="pv-block">
        <div class="pv-block-head">
          <h2>Log your support (non-custodial)</h2>
          <span class="pv-badge">Zero payment here</span>
        </div>
        <p class="pv-sub">Count your pledge toward our 100 Hearts tally and commemorative <b>Freedom Heart</b> credential recognition (no financial reward promised; no paid HeartBadge required). Complete your actual contribution directly on <a class="textlink" href="${PURISM_CAMPAIGN_URL}" target="_blank" rel="noopener">puri.sm</a>.</p>

        <form id="pv-pledge-form" class="pv-form">
          <div class="pv-form-grid">
            <div class="pv-field">
              <label for="pv-handle">HeartBadge username</label>
              <input id="pv-handle" name="handle" type="text" placeholder="@yourname" value="${esc(defaultHandle)}" autocomplete="username">
            </div>
            <div class="pv-field">
              <label for="pv-email">Email (optional)</label>
              <input id="pv-email" name="email" type="email" placeholder="you@domain.com" autocomplete="email">
            </div>
          </div>
          <div class="pv-field">
            <label>Campaign status</label>
            <div class="switch" style="margin-top:0" role="group" aria-label="Campaign status">
              <button type="button" data-pv-status="pledged_intent" aria-pressed="${pledgeStatus === 'pledged_intent'}">Planning to back</button>
              <button type="button" data-pv-status="ordered_on_purism" aria-pressed="${pledgeStatus === 'ordered_on_purism'}">Already backed on puri.sm</button>
            </div>
            <input type="hidden" name="status" value="${esc(pledgeStatus)}">
          </div>
          <div class="pv-form-grid">
            <div class="pv-field">
              <label for="pv-units">Librem 5 v2 units</label>
              <input id="pv-units" name="units" type="number" min="1" max="20" value="1">
            </div>
            <div class="pv-field">
              <label for="pv-note">Short note (optional)</label>
              <input id="pv-note" name="note" type="text" maxlength="240" placeholder="Why sovereign RISC-V matters">
            </div>
          </div>
          <label class="pv-check" for="pv-ack">
            <input id="pv-ack" name="purismAcknowledged" type="checkbox" required>
            <span>I understand all Librem 5 v2 payments go directly to Purism on puri.sm, contributions are non-refundable, delivery is not guaranteed, Steadwell’s retail return policy does not apply, and Freedom Heart recognition carries no financial reward.</span>
          </label>
          ${pledgeError ? `<p class="promo-err" style="margin:0;font-weight:700">${esc(pledgeError)}</p>` : ''}
          ${pledgeResult ? `<div class="pv-note" style="margin:0">${esc(pledgeResult)}</div>` : ''}
          <button type="submit" class="secondary wide" style="margin-top:2px" ${pledgeBusy ? 'disabled' : ''}>
            ${pledgeBusy ? 'Saving support…' : 'Record non-custodial support'}
          </button>
        </form>
      </div>

      <div class="pv-block">
        <div class="pv-block-head"><h2>Community milestones</h2></div>
        <div class="pv-timeline">
          ${COMMUNITY_MILESTONES.map(
            (m) => `<div class="pv-milestone-row ${m.supporters === 100 ? 'is-goal' : ''}">
              <span>${m.supporters.toLocaleString('en-US')} supporters${m.supporters === 100 ? ' · Community target' : ''}</span>
              <b>${usd(m.contributionUsd)}</b>
            </div>`
          ).join('')}
        </div>
      </div>`;
  }

  function developersPageHtml() {
    return `<div class="pv-eyebrow">${icon('chip', 15)} RISC-V Initiative <span class="pv-badge">Native Executable</span></div>
      <h1 id="private-title" tabindex="-1">RISC-V &amp; PureOS Engineering</h1>
      <p class="description">Our first engineering objective is a native RISC-V inference runtime that requires zero browser, Node.js, or Python in production — keeping PureOS intact for device management, communications, and hardware drivers.</p>

      <div class="pv-note">
        <b>Starting now on open RISC-V boards:</b> We are developing on existing RISC-V evaluation boards and Linux environments immediately rather than waiting until 2028, contributing upstream wherever possible.
      </div>

      <div class="pv-block">
        <div class="pv-block-head"><h2>Proposed six-layer software stack</h2></div>
        <div class="pv-cards">
          ${RISCV_ARCHITECTURE_LAYERS.map(
            (layer) => `<div class="pv-item-card">
              <div class="pv-item-top"><b>${esc(layer.level)} · ${esc(layer.name)}</b></div>
              <p>${esc(layer.detail)}</p>
            </div>`
          ).join('')}
        </div>
      </div>

      <div class="pv-block">
        <div class="pv-block-head">
          <h2>Proposed performance targets</h2>
          <span class="pv-badge is-warn">Engineering goals</span>
        </div>
        <p class="pv-sub">These are target memory and latency budgets — <b>not measured Librem 5 v2 benchmarks</b>.</p>
        <dl class="spec-list">
          ${PERFORMANCE_TARGETS.map((row) => `<div><dt>${esc(row.capability)}</dt><dd>${esc(row.target)}</dd></div>`).join('')}
        </dl>
      </div>`;
  }

  function roadmapPageHtml() {
    return `<div class="pv-eyebrow">${icon('clock', 15)} Proposed Launch Sequence <span class="pv-badge is-warn">Unconfirmed Partnership</span></div>
      <h1 id="private-title" tabindex="-1">Transparent Launch Roadmap</h1>
      <p class="description">How we plan to mobilize community support for Purism’s Librem 5 v2 campaign while building native RISC-V personal intelligence in parallel.</p>

      <div class="pv-block" style="margin-top:14px;padding-top:14px">
        <div class="pv-cards">
          ${LAUNCH_SEQUENCE.map(
            (step) => `<article class="pv-item-card">
              <div class="pv-item-role">${esc(step.window)}</div>
              <div class="pv-item-top"><b>${esc(step.title)}</b></div>
              <p>${esc(step.detail)}</p>
            </article>`
          ).join('')}
        </div>
      </div>

      <div class="pv-note is-warn">
        <b>Transparency notice:</b> These are proposed Steadwell milestones. No partnership, hardware allocation, reseller authorization, or software compatibility has been confirmed by Purism yet.
      </div>

      <div class="pv-note">
        <b>Technology with a Heart. Freedom by Design.</b> Read the full narrative on <a class="textlink" href="https://steadwell.solutions/private" target="_blank" rel="noopener">steadwell.solutions/private</a> or review our policies in the <a class="textlink" href="/legal/">Steadwell Trust Center</a>.
      </div>`;
  }

  function renderPanel(resetScroll = false) {
    const sub = privateSubrouteFromHash() || 'overview';
    document.title = ROUTE_TITLES[sub] || ROUTE_TITLES.overview;
    renderNav(sub);

    let html = overviewPageHtml();
    if (sub === 'purism') html = purismPageHtml();
    else if (sub === 'freedom') html = freedomPageHtml();
    else if (sub === 'developers') html = developersPageHtml();
    else if (sub === 'roadmap') html = roadmapPageHtml();

    if (pageEl) pageEl.innerHTML = html;
    renderFooter(sub);
    if (resetScroll && scrollEl) scrollEl.scrollTop = 0;
  }

  function renderAll(resetScroll = false) {
    const sub = privateSubrouteFromHash() || 'overview';
    if (sub !== lastSub) {
      stageView = DEFAULT_STAGE_FOR_TAB[sub] || 'phone';
      lastSub = sub;
    }
    renderStage();
    renderPanel(resetScroll);
  }

  root.addEventListener('click', (e) => {
    const navLink = e.target.closest('[data-pv-nav]');
    if (navLink) {
      e.preventDefault();
      const targetHash = navLink.dataset.pvNav;
      if (location.hash !== targetHash) {
        history.pushState(null, '', location.pathname + location.search + targetHash);
      }
      renderAll(true);
      return;
    }
    const viewBtn = e.target.closest('[data-pv-view]');
    if (viewBtn) {
      stageView = viewBtn.dataset.pvView;
      renderStage();
      return;
    }
    const colorBtn = e.target.closest('[data-pv-color]');
    if (colorBtn) {
      stageColor = Number(colorBtn.dataset.pvColor) || 0;
      renderStage();
      return;
    }
    const tileBtn = e.target.closest('[data-pv-tile]');
    if (tileBtn) {
      activeTile = tileBtn.dataset.pvTile;
      renderStage();
      return;
    }
    const swBtn = e.target.closest('[data-pv-switch]');
    if (swBtn) {
      const k = swBtn.dataset.pvSwitch;
      killSwitches = { ...killSwitches, [k]: !killSwitches[k] };
      renderStage();
      return;
    }
    const stBtn = e.target.closest('[data-pv-status]');
    if (stBtn) {
      pledgeStatus = stBtn.dataset.pvStatus;
      root.querySelectorAll('[data-pv-status]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.pvStatus === pledgeStatus))
      );
      const hidden = root.querySelector('input[name="status"]');
      if (hidden) hidden.value = pledgeStatus;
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
      const fUsd = root.querySelector('#pv-foot-usd');
      const fSub = root.querySelector('#pv-foot-sub');
      const stOrd = root.querySelector('[data-pv-stage-orders]');
      const stUsd = root.querySelector('[data-pv-stage-usd]');
      if (oEl) oEl.textContent = `${plan.orders.toLocaleString('en-US')} orders`;
      if (uEl) uEl.textContent = usd(plan.directContributionUsd);
      if (sEl) sEl.textContent = `${plan.shareOfPurismGoalPct}%`;
      if (dEl) dEl.textContent = `${plan.dailyCommunityTarget} / day`;
      if (fUsd) fUsd.textContent = usd(plan.directContributionUsd);
      if (fSub) fSub.textContent = `${plan.orders.toLocaleString('en-US')} orders · ${plan.dailyCommunityTarget}/day · Direct on puri.sm`;
      if (stOrd) stOrd.textContent = `${plan.orders.toLocaleString('en-US')} Hearts`;
      if (stUsd) stUsd.textContent = `${usd(plan.directContributionUsd)} (${plan.shareOfPurismGoalPct}% of goal)`;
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
    renderPanel(false);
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
      renderAll(false);
    }
  });

  return {
    sync() {
      const sub = privateSubrouteFromHash();
      if (!sub) return;
      renderAll(true);
      if (!communityLoaded || sub === 'freedom') loadCommunityStats();
    },
    subroute: privateSubrouteFromHash,
  };
}
