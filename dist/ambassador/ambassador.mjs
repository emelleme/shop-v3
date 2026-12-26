import { HeartBadgeShopClient, renderHeartBadgeConnectMarkup, formatHeartCode } from '../heartbadge-client.mjs?v=20261226amb1';
import { renderQrSvg } from '../qr.mjs';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (cents) =>
  (Number(cents || 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

const STATUS_LABELS = {
  awaiting_payment: 'Awaiting payment',
  payment_verification: 'Verifying billing payment',
  ready_to_credit: 'Pending Draw credit',
  pending_review: 'Pending Draw credit',
  approved: 'Approved · ready to credit',
  credited: 'Credited to HeartBadge Draw',
  paid: 'Settled',
  ineligible: 'Ineligible',
  needs_clawback: 'Refunded · clawback review',
  settlement_review: 'Needs adjustment',
  reversed: 'Reversed',
};

const hbClient = new HeartBadgeShopClient({ label: 'Steadwell Ambassador Dashboard' });
const root = document.getElementById('ambassador-app');

let activeTab = 'overview';
let registry = null;
let data = null;
let loading = false;
let errorMsg = '';
let noticeMsg = '';
let previewDemo = false;
let calcSku = 'cora-th-01';
let calcQty = 1;
let calcRobotPlan = 'turnkey'; // 'deposit' | 'turnkey'
let acceptBusy = false;
let handleSyncDraft = '';
let handleSyncBusy = false;

const DEMO_SUMMARY = {
  attributedSalesCents: 842000,
  totalCommissionCents: 168400,
  pendingSettlementCents: 68400,
  creditedCents: 100000,
  orderCount: 4,
};

async function fetchPublicRegistry() {
  try {
    const res = await fetch('/api/ambassador/registry');
    if (!res.ok) return;
    const json = await res.json();
    if (json?.registry) registry = json.registry;
  } catch {}
}

async function fetchDashboard() {
  loading = true;
  errorMsg = '';
  render();
  try {
    const res = await fetch('/api/member/ambassador', { credentials: 'same-origin' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || 'Could not load ambassador dashboard.');
    data = json;
    if (json.registry) registry = json.registry;
    if (!handleSyncDraft && json.shareHandle && !/^HB-[FL]-/i.test(json.shareHandle)) {
      handleSyncDraft = json.shareHandle;
    }
  } catch (err) {
    errorMsg = err.message || 'Could not load ambassador dashboard.';
  } finally {
    loading = false;
    render();
  }
}

async function acceptAgreement() {
  acceptBusy = true;
  errorMsg = '';
  noticeMsg = '';
  render();
  try {
    const res = await fetch('/api/member/ambassador', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept: true }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || 'Could not record agreement.');
    data = json;
    noticeMsg = 'Ambassador agreement recorded with a verifiable HeartBadge receipt.';
  } catch (err) {
    errorMsg = err.message || 'Could not record agreement.';
  } finally {
    acceptBusy = false;
    render();
  }
}

async function syncHandle(inputVal) {
  handleSyncBusy = true;
  errorMsg = '';
  noticeMsg = '';
  render();
  try {
    const res = await fetch('/api/member/ambassador', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_handle', handle: inputVal }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || 'Could not sync HeartBadge username.');
    data = json;
    noticeMsg = `Synced HeartBadge username @${json.shareParam || inputVal}.`;
  } catch (err) {
    errorMsg = err.message || 'Could not sync HeartBadge username.';
  } finally {
    handleSyncBusy = false;
    render();
  }
}

function getSelectedRegistry() {
  return data?.registry || data?.policy || registry || {
    scheduleVersion: 'commissions-2026-12-v1',
    enabled: true,
    promo: true,
    rateBps: 2500,
    workshopRateBps: 2000,
    roboticsRateBps: 1000,
    promoEndsAt: '2027-01-01T05:00:00Z',
    tiers: [],
    entries: [],
    eligibleProducts: [],
    excludedProducts: [],
  };
}

function computeCalcEarn(entry, qty) {
  if (!entry || entry.excluded || !entry.rateBps) return { orderCents: 0, earnCents: 0 };
  const isRobot = entry.category === 'robotics';
  const unitCents = isRobot && calcRobotPlan === 'deposit' ? Number(entry.depositCents || 250000) : Number(entry.priceCents || 0);
  const orderCents = unitCents * Math.max(1, qty);
  const earnCents = Math.round((orderCents * entry.rateBps) / 10000);
  return { orderCents, earnCents };
}

function renderCatalogSection(reg) {
  const entries = reg.entries || [];
  const calcOptions = entries.filter((e) => !e.excluded && Number(e.priceCents || 0) > 0);
  if (!calcOptions.some((e) => e.sku === calcSku) && calcOptions.length) {
    calcSku = calcOptions[0].sku;
  }
  const activeEntry = calcOptions.find((e) => e.sku === calcSku) || calcOptions[0];
  const calc = computeCalcEarn(activeEntry, calcQty);

  return `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <div>
          <h2>Product Catalog &amp; Commission Registry</h2>
          <p class="sub" style="margin:0">Single source of truth · Schedule <span class="mono">${esc(reg.scheduleVersion)}</span> · Credited directly to HeartBadge Draw after Stripe settlement.</p>
        </div>
        <a class="btn sm" href="/legal/commissions/" target="_blank" rel="noopener">Official Schedule ↗</a>
      </div>

      <div class="rate-tier-grid">
        ${(reg.tiers || []).map((t) => `
          <div class="tier-card">
            <div class="tier-card-head">
              <strong>${t.ratePercent}%</strong>
              <span class="pill ${t.status === 'live' ? 'ok' : t.status === 'excluded' ? 'danger' : ''}">${esc(t.status === 'live' ? 'Live in Checkout' : t.status === 'excluded' ? 'Excluded' : 'Paused')}</span>
            </div>
            <div style="font-weight:700;font-size:.94rem;margin-bottom:3px">${esc(t.label)}</div>
            <small>${esc(t.summary)}</small>
          </div>
        `).join('')}
      </div>

      <div class="calc-box">
        <div>
          <label for="calc-sku" style="display:block;font-size:.76rem;font-weight:700;color:var(--muted);margin-bottom:4px">Estimate Commission by Product</label>
          <select id="calc-sku" class="select" style="width:100%">
            ${calcOptions.map((e) => `<option value="${esc(e.sku)}" ${e.sku === calcSku ? 'selected' : ''}>${esc(e.name)} (${e.ratePercent}% · ${esc(e.priceLabel)})</option>`).join('')}
          </select>
          ${activeEntry?.category === 'robotics' ? `
            <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
              <button type="button" class="btn sm ${calcRobotPlan === 'turnkey' ? 'dark' : ''}" data-robot-plan="turnkey">Full Turnkey ($45k / $55k)</button>
              <button type="button" class="btn sm ${calcRobotPlan === 'deposit' ? 'dark' : ''}" data-robot-plan="deposit">Build Slot Deposit ($2,500/unit)</button>
            </div>
          ` : ''}
        </div>
        <div>
          <label for="calc-qty" style="display:block;font-size:.76rem;font-weight:700;color:var(--muted);margin-bottom:4px">Units</label>
          <input id="calc-qty" type="number" min="1" max="25" value="${calcQty}" class="input" style="min-width:90px;width:100%">
        </div>
        <div class="calc-result">
          <span>Your Commission (${activeEntry ? activeEntry.ratePercent : 0}%)</span>
          <strong>${usd(calc.earnCents)}</strong>
          <small style="font-size:.75rem;color:var(--muted)">On ${usd(calc.orderCents)} full-price subtotal</small>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>SKU / Offering</th><th>Category</th><th>Price</th><th>Commission Rate</th><th>Est. Per Unit</th><th>Checkout Status</th></tr></thead>
          <tbody>
            ${entries.map((e) => {
              const perUnit = e.excluded || !e.priceCents || !e.rateBps ? null : Math.round((e.priceCents * e.rateBps) / 10000);
              return `<tr>
                <td><strong>${esc(e.name)}</strong><small style="display:block;color:var(--muted)">${esc(e.notes)}</small></td>
                <td><span class="mono">${esc(e.sku)}</span></td>
                <td>${esc(e.priceLabel)}</td>
                <td><strong>${e.ratePercent}%</strong></td>
                <td>${perUnit ? `<strong>${usd(perUnit)}</strong>${e.depositCents ? `<small style="display:block;color:var(--muted)">${usd(Math.round((e.depositCents * e.rateBps) / 10000))} on deposit</small>` : ''}` : '—'}</td>
                <td><span class="pill ${e.status === 'live' ? 'ok' : e.status === 'excluded' ? 'danger' : ''}">${esc(e.status === 'live' ? 'Live' : e.status === 'excluded' ? 'Excluded' : 'Paused')}</span></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderMarketingSection(links, displayHandle) {
  const vanity = links?.vanityUrl || 'https://shop.steadwell.solutions/yourname';
  const queryUrl = links?.queryUrl || 'https://shop.steadwell.solutions/?ref=yourname';
  const roboticsUrl = links?.roboticsUrl || 'https://shop.steadwell.solutions/?ref=yourname#robotics';
  const tag = displayHandle || '@yourname';
  const snippets = [
    {
      title: 'FTC Disclosure Statement (Required when sharing links)',
      text: `Disclosure: I'm a Steadwell Ambassador and earn a commission on qualifying full-price hardware & robotics purchases through my link at no extra cost to you.`,
    },
    {
      title: 'CoRA TH-01 + Steadwell Sound Pocket (Short Social / SMS)',
      text: `If you want local-first AI that actually stays in your room (CoRA TH-01 tablet or screenless Sound Pocket wearable), check out Steadwell Solutions: ${vanity}\nOr enter ${tag} at checkout.\n(Disclosure: I'm a Steadwell Ambassador and may earn a commission on qualifying full-price purchases — Steadwell Sight excluded.)`,
    },
    {
      title: 'Workshop & Studio Local AI Workstations (VITA Edge / Studio · 20%)',
      text: `Looking for a dedicated private AI computer for your office or creative studio? VITA Edge ($2,499) & VITA Studio ($4,199) run CoRA and Trellis locally on your own desk: ${vanity}\nUse referrer ${tag} at checkout. (Ambassador disclosure: qualifying purchases earn me a commission; same price for you.)`,
    },
    {
      title: 'Steadwell Robotics — Roboto 01 RP1 & RP1 Pro (10%)',
      text: `Steadwell Robotics is taking Q1 2027 orders for open-source RoboParty Roboto 01 (RP1 $45k / RP1 Pro $55k, or $2,500 slot deposit). Configure in 3D here: ${roboticsUrl}\nEnter ${tag} on Robotics checkout. (Ambassador disclosure: I earn a 10% commission on qualifying full-price Robotics orders.)`,
    },
  ];
  return `
    <section class="card">
      <h2>Approved Marketing Resources &amp; Disclosures</h2>
      <p class="sub">Copy-ready messages written to comply with <a href="/legal/transparency/">Steadwell Disclosure Standards</a> and FTC endorsement rules. Never imply referral buyers pay a higher price.</p>
      ${snippets.map((s, idx) => `
        <div class="snippet">
          <div class="snippet-head">
            <strong>${esc(s.title)}</strong>
            <button type="button" class="btn sm" data-copy-snippet="${idx}">Copy</button>
          </div>
          <p id="snippet-text-${idx}">${esc(s.text)}</p>
        </div>
      `).join('')}
      <p class="sub" style="margin:12px 0 0">Backup link formats: <span class="mono">${esc(vanity)}</span> · <span class="mono">${esc(queryUrl)}</span></p>
    </section>
  `;
}

function renderSalesSection(sales) {
  return `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px">
        <div>
          <h2>Sales &amp; Commission History</h2>
          <p class="sub" style="margin:0">Buyer emails, addresses, phone numbers, and prescriptions are never shown here to protect customer privacy.</p>
        </div>
        <button type="button" class="btn sm" data-amb="refresh" ${loading ? 'disabled' : ''}>${loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      ${sales?.length ? `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Items &amp; Schedule</th><th>Eligible</th><th>Commission</th><th>Status</th><th>HeartBadge Draw</th></tr></thead>
            <tbody>
              ${sales.map((s) => `
                <tr>
                  <td><strong>${esc(s.orderNumber)}</strong>${s.kind === 'access_renewal' ? `<small style="display:block;color:var(--muted)">Access renewal (${esc(new Date(s.periodStart).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }))})</small>` : `<small style="display:block;color:var(--muted)">${esc(s.attributedAt || '')}</small>`}</td>
                  <td>${s.lines?.length ? s.lines.map((l) => `<div>${esc(l.name)} · ${l.rateBps / 100}% (${usd(l.commissionCents)})</div>`).join('') : `${s.rateBps / 100}%`}<small class="mono" style="color:var(--muted)">${esc(s.commissionScheduleVersion || 'commissions-2026-12-v1')}</small></td>
                  <td>${usd(s.eligibleCents)}</td>
                  <td><strong>${usd(s.commissionCents)}</strong></td>
                  <td><span class="pill ${['credited', 'paid'].includes(s.status) ? 'ok' : ['needs_clawback', 'ineligible', 'reversed'].includes(s.status) ? 'danger' : 'pending'}">${esc(STATUS_LABELS[s.status] || s.status)}</span></td>
                  <td>${s.hbCreditedAt ? `Credited ${esc(s.hbCreditedAt)}` : s.hbReversedAt ? `Reversed ${esc(s.hbReversedAt)}` : s.status === 'ready_to_credit' ? 'Queued for admin Draw push' : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : '<div class="notice">No referred sales recorded yet. Share your personal link (<span class="mono">shop.steadwell.solutions/yourname</span>) or have buyers enter your HeartBadge username at checkout.</div>'}
    </section>
  `;
}

function renderBadgeSection(reg, agreement) {
  const snap = hbClient.getSnapshot();
  const s = snap.session || {};
  return `
    <div class="grid-2">
      <section class="card">
        <h2>My Steadwell Badge &amp; Agreement Receipt</h2>
        <p class="sub">Your participation credential links your persistent HeartBadge identity to Steadwell’s independently versioned Ambassador agreements.</p>
        ${agreement ? `
          <div class="receipt-box">
            <div class="receipt-row"><span>Credential ID</span><strong class="mono">${esc(agreement.credentialId || 'Issued')}</strong></div>
            <div class="receipt-row"><span>Program Status</span><span class="pill ok">${esc(agreement.programStatus || 'active')}</span></div>
            <div class="receipt-row"><span>HeartBadge Member</span><strong class="mono">${esc(s.displayId || s.handle || s.memberRef || 'Connected')}</strong></div>
            <div class="receipt-row"><span>Agreement Version</span><span class="mono">${esc(agreement.agreementVersion)}</span></div>
            <div class="receipt-row"><span>Commission Schedule</span><span class="mono">${esc(agreement.commissionScheduleVersion)}</span></div>
            <div class="receipt-row"><span>Disclosure Policy</span><span class="mono">${esc(agreement.disclosurePolicyVersion)}</span></div>
            <div class="receipt-row"><span>Accepted Timestamp</span><span class="mono">${esc(agreement.acceptedAt)}</span></div>
            <div class="receipt-row"><span>Agreement SHA-256 Hash</span><span class="mono" style="word-break:break-all;text-align:right">${esc(agreement.agreementHash)}</span></div>
          </div>
          ${!data?.agreementCurrent ? `<p style="margin-top:14px"><button type="button" class="btn primary" data-amb="accept" ${acceptBusy ? 'disabled' : ''}>Accept Updated Schedule (${esc(reg.scheduleVersion)})</button></p>` : ''}
        ` : `
          <div class="notice" style="margin-bottom:14px">You haven’t recorded your Steadwell Ambassador agreement receipt yet. Review the Trust Center terms and record your verifiable acceptance below or in <a href="/start/">/start/</a>.</div>
          <button type="button" class="btn primary" data-amb="accept" ${acceptBusy ? 'disabled' : ''}>${acceptBusy ? 'Recording receipt…' : 'Accept Agreements & Issue Receipt'}</button>
        `}
      </section>
      <section class="card">
        <h2>Agreements &amp; Trust Center Policies</h2>
        <p class="sub">Ambassador policies are versioned separately from customer Terms of Service. Commission updates preserve historical receipts per sale.</p>
        <div style="display:grid;gap:10px">
          <a class="btn" style="justify-content:space-between" href="/legal/ambassador/" target="_blank" rel="noopener"><span>Ambassador Program Agreement</span><span class="mono">${esc(reg.agreements?.agreementVersion || 'ambassador-v0.1-draft')} ↗</span></a>
          <a class="btn" style="justify-content:space-between" href="/legal/commissions/" target="_blank" rel="noopener"><span>Commission Schedule</span><span class="mono">${esc(reg.scheduleVersion)} ↗</span></a>
          <a class="btn" style="justify-content:space-between" href="/legal/transparency/" target="_blank" rel="noopener"><span>Commercial Disclosures &amp; Conduct</span><span class="mono">${esc(reg.agreements?.disclosurePolicyVersion || 'disclosure-v0.1-draft')} ↗</span></a>
          <a class="btn" style="justify-content:space-between" href="/legal/credentials/" target="_blank" rel="noopener"><span>HeartBadge Credentials &amp; Verification</span><span class="mono">credentials-v0.1-draft ↗</span></a>
        </div>
      </section>
    </div>
  `;
}

function render() {
  const snap = hbClient.getSnapshot();
  const reg = getSelectedRegistry();
  const connected = snap.connected && snap.session?.method !== 'test_pass';

  if (!connected) {
    const demoKpi = previewDemo ? DEMO_SUMMARY : { attributedSalesCents: 0, totalCommissionCents: 0, pendingSettlementCents: 0, creditedCents: 0 };
    root.innerHTML = `
      <section class="hero">
        <div>
          <p class="eyebrow">Steadwell Ambassador Business Hub</p>
          <h1>Share local-first AI &amp; Robotics. Track every dollar into HeartBadge Draw.</h1>
          <p>Earn 25% on CoRA TH-01, Sound &amp; Access through Dec 31 ET, 20% on VITA / Foundry workstations, and 10% on RoboParty RP1 / RP1 Pro humanoids.</p>
        </div>
        <div class="hero-badges">
          <div class="hero-stat"><strong>25%</strong><span>Retail &amp; Access</span></div>
          <div class="hero-stat"><strong>20%</strong><span>Workshop &amp; Studio</span></div>
          <div class="hero-stat"><strong>10%</strong><span>Robotics RP1 / Pro</span></div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>Connect your HeartBadge to open your live dashboard</h2>
          <p class="sub">Sign in with your free HeartBadge to load your personal vanity link (<span class="mono">shop.steadwell.solutions/yourname</span>), QR code, live sales ledger, and Draw balance.</p>
          ${renderHeartBadgeConnectMarkup(snap, { nextPath: '/ambassador/', heading: '', subtitle: '', esc })}
          <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn" href="/start/">New here? Start the 7-Step Onboarding →</a>
            <button type="button" class="btn" data-amb="toggle-demo">${previewDemo ? 'Hide Illustrative Numbers' : 'Preview Illustrative Demo Numbers'}</button>
          </div>
        </section>

        <section class="card">
          <h2>What your dashboard tracks</h2>
          <p class="sub">${previewDemo ? 'Illustrative dashboard data shown below — not actual or projected earnings.' : 'Connect your HeartBadge to replace $0.00 placeholders with your live ledger.'}</p>
          <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))">
            <div class="kpi"><span>Attributed sales</span><strong>${usd(demoKpi.attributedSalesCents)}</strong><small>${previewDemo ? 'Illustrative demo' : 'Sign in to load'}</small></div>
            <div class="kpi"><span>Total commissions</span><strong>${usd(demoKpi.totalCommissionCents)}</strong><small>${previewDemo ? 'Illustrative demo' : 'Schedule ' + esc(reg.scheduleVersion)}</small></div>
            <div class="kpi"><span>Pending settlement</span><strong>${usd(demoKpi.pendingSettlementCents)}</strong><small>${previewDemo ? 'Illustrative demo' : 'Paid → ready for Draw'}</small></div>
            <div class="kpi"><span>Available / In Draw</span><strong>${usd(demoKpi.creditedCents)}</strong><small>heartbadge.com/dashboard</small></div>
          </div>
        </section>
      </div>

      ${renderCatalogSection(reg)}
    `;
    return;
  }

  const realTotals = data?.totals || {};
  const showDemo = previewDemo && Number(realTotals.orderCount || 0) === 0;
  const kpiTotals = showDemo ? DEMO_SUMMARY : realTotals;
  const shareParam = data?.shareParam || data?.referralCode || '';
  const vanityUrl = data?.links?.vanityUrl || (shareParam ? `${location.origin}/${encodeURIComponent(shareParam)}` : `${location.origin}/yourname`);
  const queryUrl = data?.links?.queryUrl || (shareParam ? `${location.origin}/?ref=${encodeURIComponent(shareParam)}` : '');
  const roboticsUrl = data?.links?.roboticsUrl || (shareParam ? `${location.origin}/?ref=${encodeURIComponent(shareParam)}#robotics` : '');
  const displayHandle = data?.shareHandle && !/^HB-[FL]-/i.test(data.shareHandle) ? `@${data.shareHandle}` : (snap.session?.displayId || 'Member');
  const drawUrl = data?.hbDrawUrl || 'https://heartbadge.com/dashboard';

  root.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">Steadwell Ambassador · Connected as ${esc(displayHandle)}</p>
        <h1>Your Steadwell Partner Storefront</h1>
        <p>${data?.agreementCurrent ? `Active credential <span class="mono">${esc(data.agreement.credentialId)}</span> · Schedule <span class="mono">${esc(reg.scheduleVersion)}</span>.` : 'Accept your versioned Ambassador Agreement below or in /start/ to issue your verifiable Steadwell receipt.'}</p>
      </div>
      <div class="hero-badges">
        <a class="btn primary" href="${esc(drawUrl)}" target="_blank" rel="noopener">Open HeartBadge Draw ↗</a>
        <button type="button" class="nav-btn" data-amb="logout">Sign out</button>
      </div>
    </section>

    ${errorMsg ? `<div class="alert err" role="alert">${esc(errorMsg)}</div>` : ''}
    ${noticeMsg ? `<div class="alert ok" role="status">${esc(noticeMsg)}</div>` : ''}
    ${!data?.agreementCurrent && !loading ? `
      <div class="notice" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <span><strong>Action needed:</strong> Record your versioned Steadwell Ambassador Agreement acceptance (<span class="mono">${esc(reg.agreements?.agreementVersion || 'ambassador-v0.1-draft')}</span>) so your participation receipt stays current.</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn sm primary" data-amb="accept" ${acceptBusy ? 'disabled' : ''}>${acceptBusy ? 'Saving…' : 'Accept & Issue Receipt'}</button>
          <a class="btn sm" href="/start/">Review in /start/</a>
        </div>
      </div>
    ` : ''}

    <section class="kpis" aria-label="Ambassador KPIs">
      <div class="kpi">
        <span>Attributed sales</span>
        <strong>${usd(kpiTotals.attributedSalesCents)}</strong>
        <small>${showDemo ? 'Illustrative demo (0 live orders)' : `${Number(realTotals.orderCount || 0)} qualifying orders`}</small>
      </div>
      <div class="kpi">
        <span>Total commissions</span>
        <strong>${usd(kpiTotals.totalCommissionCents)}</strong>
        <small>25% Retail · 20% Workshop · 10% Robotics</small>
      </div>
      <div class="kpi">
        <span>Pending settlement</span>
        <strong>${usd(kpiTotals.pendingSettlementCents)}</strong>
        <small>Ready + awaiting payment</small>
      </div>
      <div class="kpi">
        <span>In HeartBadge Draw</span>
        <strong>${usd(kpiTotals.creditedCents)}</strong>
        <small><a href="${esc(drawUrl)}" target="_blank" rel="noopener">Manage withdrawal ↗</a></small>
      </div>
    </section>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
      <nav class="tabs" role="tablist" aria-label="Dashboard sections">
        <button type="button" class="tab" role="tab" aria-selected="${activeTab === 'overview'}" data-tab="overview">Share Link &amp; QR</button>
        <button type="button" class="tab" role="tab" aria-selected="${activeTab === 'catalog'}" data-tab="catalog">Catalog &amp; Calculator</button>
        <button type="button" class="tab" role="tab" aria-selected="${activeTab === 'sales'}" data-tab="sales">Sales &amp; History (${(data?.sales || []).length})</button>
        <button type="button" class="tab" role="tab" aria-selected="${activeTab === 'marketing'}" data-tab="marketing">Marketing Resources</button>
        <button type="button" class="tab" role="tab" aria-selected="${activeTab === 'badge'}" data-tab="badge">Badge &amp; Agreements</button>
      </nav>
      ${Number(realTotals.orderCount || 0) === 0 ? `<button type="button" class="btn sm" data-amb="toggle-demo">${previewDemo ? 'Show Live $0.00' : 'Preview Illustrative Demo'}</button>` : ''}
    </div>

    ${activeTab === 'overview' ? `
      <div class="grid-2">
        <section class="card">
          <h2>Your Personal Referral Links</h2>
          <p class="sub">Share any link below, or tell buyers to type <strong class="mono">${esc(displayHandle)}</strong> on Hardware or Robotics checkout.</p>
          <div class="link-row">
            <label for="vanity-url">Clean Vanity URL (redirects cleanly &amp; sets 7-day attribution cookie)</label>
            <input id="vanity-url" class="input mono" readonly value="${esc(vanityUrl)}">
            <button type="button" class="btn dark" data-copy-input="vanity-url">Copy vanity URL</button>
          </div>
          ${queryUrl ? `
            <div class="link-row">
              <label for="query-url">Direct Query URL</label>
              <input id="query-url" class="input mono" readonly value="${esc(queryUrl)}">
              <button type="button" class="btn" data-copy-input="query-url">Copy</button>
            </div>
          ` : ''}
          ${roboticsUrl ? `
            <div class="link-row">
              <label for="robotics-url">Direct Robotics 3D Configurator Link (RP1 / RP1 Pro · 10%)</label>
              <input id="robotics-url" class="input mono" readonly value="${esc(roboticsUrl)}">
              <button type="button" class="btn" data-copy-input="robotics-url">Copy</button>
            </div>
          ` : ''}
          ${data?.needsHandleSync ? `
            <form id="sync-handle-form" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line)">
              <label for="sync-handle-input" style="display:block;font-size:.82rem;font-weight:700;margin-bottom:5px">Sync your HeartBadge @username for a cleaner vanity URL</label>
              <div class="link-row" style="margin:0">
                <input id="sync-handle-input" class="input" value="${esc(handleSyncDraft)}" placeholder="e.g. yourname" ${handleSyncBusy ? 'disabled' : ''}>
                <button type="submit" class="btn primary" ${handleSyncBusy ? 'disabled' : ''}>${handleSyncBusy ? 'Syncing…' : 'Sync @username'}</button>
              </div>
            </form>
          ` : ''}
        </section>

        <section class="card">
          <h2>In-Person &amp; Print QR Code</h2>
          <p class="sub">Camera-scannable QR encoding <span class="mono">${esc(vanityUrl)}</span>. Great for demos, business cards, and showroom cards.</p>
          <div class="qr-panel">
            <div class="qr-wrap" id="qr-container">${renderQrSvg(vanityUrl, 'Steadwell Ambassador Referral QR Code')}</div>
            <div style="display:grid;gap:8px;flex:1;min-width:170px">
              <strong style="font-size:.95rem">${esc(displayHandle)}</strong>
              <small style="color:var(--muted)">Points directly to your Steadwell Shop referral URL with 7-day attribution cookie.</small>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn sm dark" data-amb="download-qr">Download QR (.svg)</button>
                <a class="btn sm" href="${esc(vanityUrl)}" target="_blank" rel="noopener">Test link ↗</a>
              </div>
            </div>
          </div>
        </section>
      </div>
      ${renderSalesSection(data?.sales || [])}
    ` : ''}

    ${activeTab === 'catalog' ? renderCatalogSection(reg) : ''}
    ${activeTab === 'sales' ? renderSalesSection(data?.sales || []) : ''}
    ${activeTab === 'marketing' ? renderMarketingSection(data?.links, displayHandle) : ''}
    ${activeTab === 'badge' ? renderBadgeSection(reg, data?.agreement) : ''}
  `;
}

root.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    render();
    return;
  }
  const hbBtn = e.target.closest('[data-hb]');
  if (hbBtn) {
    const act = hbBtn.dataset.hb;
    if (act === 'start-pair') hbClient.startPair();
    else if (act === 'oidc') hbClient.startOidc('/ambassador/');
    else if (act === 'passkey-login') hbClient.loginWithPasskey();
    return;
  }
  const ambBtn = e.target.closest('[data-amb]');
  if (ambBtn) {
    const act = ambBtn.dataset.amb;
    if (act === 'refresh') fetchDashboard();
    else if (act === 'accept') acceptAgreement();
    else if (act === 'toggle-demo') { previewDemo = !previewDemo; render(); }
    else if (act === 'logout') hbClient.logout().then(() => { data = null; render(); });
    else if (act === 'download-qr') {
      const svgEl = document.querySelector('#qr-container svg');
      if (!svgEl) return;
      const blob = new Blob([svgEl.outerHTML], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `steadwell-${(data?.shareParam || 'ambassador').replace(/[^a-zA-Z0-9_-]/g, '')}-qr.svg`;
      a.click();
      URL.revokeObjectURL(url);
    }
    return;
  }
  const copyInputId = e.target.closest('[data-copy-input]')?.dataset?.copyInput;
  if (copyInputId) {
    const input = document.getElementById(copyInputId);
    if (!input) return;
    navigator.clipboard?.writeText(input.value).then(() => {
      noticeMsg = 'Copied to clipboard.';
      render();
    }).catch(() => { input.select(); });
    return;
  }
  const snipIdx = e.target.closest('[data-copy-snippet]')?.dataset?.copySnippet;
  if (snipIdx !== undefined) {
    const el = document.getElementById(`snippet-text-${snipIdx}`);
    if (!el) return;
    navigator.clipboard?.writeText(el.textContent || '').then(() => {
      noticeMsg = 'Copied message snippet to clipboard.';
      render();
    });
    return;
  }
  const planBtn = e.target.closest('[data-robot-plan]');
  if (planBtn) {
    calcRobotPlan = planBtn.dataset.robotPlan === 'deposit' ? 'deposit' : 'turnkey';
    render();
  }
});

root.addEventListener('change', (e) => {
  if (e.target.id === 'calc-sku') { calcSku = e.target.value; render(); }
  else if (e.target.id === 'calc-qty') { calcQty = Math.max(1, Math.min(25, Number(e.target.value) || 1)); render(); }
});

root.addEventListener('input', (e) => {
  if (e.target.id === 'hb-code-input') e.target.value = formatHeartCode(e.target.value);
  else if (e.target.id === 'sync-handle-input') handleSyncDraft = e.target.value;
});

root.addEventListener('submit', (e) => {
  if (e.target.dataset?.hbForm === 'redeem') {
    e.preventDefault();
    const code = new FormData(e.target).get('code') || '';
    hbClient.redeemCode(String(code));
    return;
  }
  if (e.target.id === 'sync-handle-form') {
    e.preventDefault();
    syncHandle(handleSyncDraft);
  }
});

hbClient.onChange = (snap) => {
  if (snap.connected && snap.session?.method !== 'test_pass' && !data && !loading) {
    fetchDashboard();
  } else {
    render();
  }
};

Promise.all([fetchPublicRegistry(), hbClient.init()]).then(([, snap]) => {
  if (snap?.connected && snap.session?.method !== 'test_pass') {
    fetchDashboard();
  } else {
    render();
  }
});
