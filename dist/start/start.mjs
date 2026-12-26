import { HeartBadgeShopClient, renderHeartBadgeConnectMarkup, formatHeartCode } from '../heartbadge-client.mjs?v=20261226amb1';
import { renderQrSvg } from '../qr.mjs';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hbClient = new HeartBadgeShopClient({ label: 'Steadwell Ambassador Onboarding' });
const root = document.getElementById('start-app');

let registry = null;
let memberData = null;
let loading = false;
let errorMsg = '';
let noticeMsg = '';
let checks = {
  understandProducts: false,
  acceptAgreement: false,
  acceptCommissions: false,
  acceptDisclosure: false,
};
let enrollBusy = false;
let handleSyncDraft = '';
let handleSyncBusy = false;

async function loadRegistry() {
  try {
    const res = await fetch('/api/ambassador/registry');
    if (res.ok) {
      const json = await res.json();
      if (json?.registry) registry = json.registry;
    }
  } catch {}
}

async function loadMemberState() {
  loading = true;
  render();
  try {
    const res = await fetch('/api/member/ambassador', { credentials: 'same-origin' });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      memberData = json;
      if (json.registry) registry = json.registry;
      if (json.agreementCurrent) {
        checks = { understandProducts: true, acceptAgreement: true, acceptCommissions: true, acceptDisclosure: true };
      }
      if (!handleSyncDraft && json.shareHandle && !/^HB-[FL]-/i.test(json.shareHandle)) {
        handleSyncDraft = json.shareHandle;
      }
    }
  } catch {}
  loading = false;
  render();
}

async function syncStartHandle(inputVal) {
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
    memberData = json;
    noticeMsg = `Synced HeartBadge username @${json.shareParam || inputVal}.`;
  } catch (err) {
    errorMsg = err.message || 'Could not sync HeartBadge username.';
  } finally {
    handleSyncBusy = false;
    render();
  }
}

async function completeOnboarding() {
  if (!checks.understandProducts || !checks.acceptAgreement || !checks.acceptCommissions || !checks.acceptDisclosure) {
    errorMsg = 'Confirm all orientation and agreement checkboxes before completing enrollment.';
    render();
    return;
  }
  enrollBusy = true;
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
    if (!res.ok) throw new Error(json?.error || 'Could not record ambassador agreement.');
    memberData = json;
    noticeMsg = 'Welcome aboard! Your Steadwell Ambassador receipt and storefront links are live.';
  } catch (err) {
    errorMsg = err.message || 'Could not record ambassador agreement.';
  } finally {
    enrollBusy = false;
    render();
  }
}

function render() {
  const snap = hbClient.getSnapshot();
  const connected = snap.connected && snap.session?.method !== 'test_pass';
  const reg = memberData?.registry || registry || {
    scheduleVersion: 'commissions-2026-12-v1',
    agreements: { agreementVersion: 'ambassador-v0.1-draft', disclosurePolicyVersion: 'disclosure-v0.1-draft' },
    rateBps: 2500,
    workshopRateBps: 2000,
    roboticsRateBps: 1000,
    tiers: [],
  };
  const agreement = memberData?.agreement || null;
  const enrolled = Boolean(memberData?.agreementCurrent);
  const vanityUrl = memberData?.links?.vanityUrl || `${location.origin}/yourname`;
  const displayHandle = memberData?.shareHandle && !/^HB-[FL]-/i.test(memberData.shareHandle)
    ? `@${memberData.shareHandle}`
    : (snap.session?.displayId || '@yourname');

  root.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">The Steadwellian Journey</p>
        <h1>Become a Steadwell Ambassador</h1>
        <p>Free to join. Real products. Meaningful opportunities. Help people adopt local-first personal AI and open-source robotics — and settle commissions straight into HeartBadge Draw.</p>
      </div>
      <div class="hero-badges">
        <div class="hero-stat"><strong>25%</strong><span>Retail &amp; Access</span></div>
        <div class="hero-stat"><strong>20%</strong><span>Workshop &amp; Studio</span></div>
        <div class="hero-stat"><strong>10%</strong><span>Robotics RP1 / Pro</span></div>
      </div>
    </section>

    ${errorMsg ? `<div class="alert err" role="alert">${esc(errorMsg)}</div>` : ''}
    ${noticeMsg ? `<div class="alert ok" role="status">${esc(noticeMsg)}</div>` : ''}

    <div class="journey">
      <section class="step-card ${connected ? 'is-done' : ''}">
        <div class="step-num">${connected ? '✓' : '1'}</div>
        <div>
          <h3>Establish your HeartBadge</h3>
          <p class="sub">Free account, passkey, and unique username at <a href="https://heartbadge.com" target="_blank" rel="noopener">heartbadge.com ↗</a>. Your HeartBadge carries your identity, credentials, and HeartBadge Draw balance.</p>
          ${connected ? `
            <div class="alert ok" style="margin:0">
              Connected as <strong class="mono">${esc(displayHandle)}</strong> (${esc(snap.session?.badgeTier || 'member')}) · <a href="/ambassador/">Go straight to Dashboard →</a>
            </div>
            ${memberData?.needsHandleSync ? `
              <form id="start-sync-handle" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                <input id="start-handle-input" class="input" style="max-width:260px" value="${esc(handleSyncDraft)}" placeholder="Enter your HeartBadge @username" ${handleSyncBusy ? 'disabled' : ''}>
                <button type="submit" class="btn sm dark" ${handleSyncBusy ? 'disabled' : ''}>${handleSyncBusy ? 'Syncing…' : 'Link @username for vanity link'}</button>
              </form>
            ` : ''}
          ` : renderHeartBadgeConnectMarkup(snap, { nextPath: '/start/', heading: '', subtitle: '', esc })}
        </div>
      </section>

      <section class="step-card is-done">
        <div class="step-num">2</div>
        <div>
          <h3>Discover Steadwell</h3>
          <p class="sub">Technology with a Heart — personal hardware built so customers truly own their compute, voice, and memory without mandatory cloud lock-in.</p>
          <div class="rate-tier-grid" style="margin:0">
            <div class="tier-card"><div class="tier-card-head"><strong>25%</strong><span class="pill ok">Live through Dec 31 ET</span></div><div style="font-weight:700">CoRA TH-01 ($499), Sound Pocket ($299) &amp; Access ($6.99/mo or $69.99/yr)</div><small>Plus Bluetooth Mic ($35), Pocket ($499), and Creator Pack ($299). Access pays for the first 12 months.</small></div>
            <div class="tier-card"><div class="tier-card-head"><strong>20%</strong><span class="pill ok">Live</span></div><div style="font-weight:700">Workshop &amp; Studio Workstations</div><small>VITA Edge ($2,499 → $499.80), VITA Studio ($4,199 → $839.80), Foundry GX1 ($4,299 → $859.80).</small></div>
            <div class="tier-card"><div class="tier-card-head"><strong>10%</strong><span class="pill ok">Live</span></div><div style="font-weight:700">Steadwell Robotics (RP1 &amp; RP1 Pro)</div><small>$45k–$55k turnkey ($4,500–$5,500) or $2,500 build-slot deposits ($250/unit) via Stripe Checkout.</small></div>
            <div class="tier-card"><div class="tier-card-head"><strong>0%</strong><span class="pill danger">Excluded</span></div><div style="font-weight:700">Steadwell Sight &amp; Recruitment</div><small>Steadwell Sight ($499 + custom Halo lenses), promo-discounted orders, tax, shipping, self-referrals, and recruitment earn 0%.</small></div>
          </div>
        </div>
      </section>

      <section class="step-card ${checks.understandProducts ? 'is-done' : ''}">
        <div class="step-num">3</div>
        <div>
          <h3>Learn &amp; prepare — responsible selling</h3>
          <p class="sub">Our reputation is built on clarity. Buyers always pay the exact same price with or without your referral.</p>
          <div class="check-list">
            <label class="check-row"><input type="checkbox" data-chk="understandProducts" ${checks.understandProducts ? 'checked' : ''}><span>I understand that local-first hardware runs privately on-device, Steadwell Access ($6.99/mo or $69.99/yr) is an optional private cloud, and I will disclose my affiliate relationship clearly whenever sharing links (<a href="/legal/transparency/" target="_blank" rel="noopener">Disclosure Standards ↗</a>).</span></label>
          </div>
        </div>
      </section>

      <section class="step-card ${enrolled ? 'is-done' : ''}">
        <div class="step-num">${enrolled ? '✓' : '4'}</div>
        <div>
          <h3>Accept ambassador agreements</h3>
          <p class="sub">Independently versioned from customer Terms so rate updates preserve your historical earnings.</p>
          <details style="margin:0 0 12px;border:1px solid var(--line);border-radius:11px;background:#f8faf8;padding:10px 14px">
            <summary style="cursor:pointer;font-weight:700;font-size:.88rem;color:var(--brand)">Review key Steadwell Ambassador terms summary before accepting</summary>
            <ul style="margin:10px 0 4px;padding-left:18px;font-size:.85rem;color:#2b382f">
              <li><strong>Independent role:</strong> Free to join, zero inventory/recruiting requirements; independent referrer (not an employee or agent).</li>
              <li><strong>Rates &amp; exclusions:</strong> 25% retail &amp; Access (12 mos, through Dec 31 ET), 20% Workshop/Studio, 10% Robotics; 0% on Sight, lenses, promo codes, tax, shipping, self-referrals &amp; recruitment.</li>
              <li><strong>Settlement &amp; clawbacks:</strong> Paid into HeartBadge Draw after Stripe payment settles; refunded/disputed orders reverse the commission.</li>
              <li><strong>Honest disclosures:</strong> Disclose your affiliate connection clearly per FTC rules; buyer privacy is strictly protected.</li>
            </ul>
          </details>
          <div class="check-list">
            <label class="check-row"><input type="checkbox" data-chk="acceptAgreement" ${checks.acceptAgreement ? 'checked' : ''}><span>I accept the <a href="/legal/ambassador/" target="_blank" rel="noopener">Steadwell Ambassador Program Agreement</a> (<span class="mono">${esc(reg.agreements?.agreementVersion || 'ambassador-v0.1-draft')}</span>).</span></label>
            <label class="check-row"><input type="checkbox" data-chk="acceptCommissions" ${checks.acceptCommissions ? 'checked' : ''}><span>I accept the <a href="/legal/commissions/" target="_blank" rel="noopener">Commission Schedule</a> (<span class="mono">${esc(reg.scheduleVersion)}</span>) including refund/dispute clawback terms.</span></label>
            <label class="check-row"><input type="checkbox" data-chk="acceptDisclosure" ${checks.acceptDisclosure ? 'checked' : ''}><span>I agree to the <a href="/legal/transparency/" target="_blank" rel="noopener">Commercial Disclosures &amp; Conduct Policy</a> (<span class="mono">${esc(reg.agreements?.disclosurePolicyVersion || 'disclosure-v0.1-draft')}</span>).</span></label>
          </div>
          ${connected
            ? `<button type="button" class="btn primary" data-start="enroll" ${enrollBusy ? 'disabled' : ''}>${enrollBusy ? 'Recording SHA-256 Receipt…' : enrolled ? 'Agreement Recorded — Refresh Receipt' : 'Accept Agreements & Activate Ambassador Badge'}</button>`
            : `<button type="button" class="btn" disabled>Connect HeartBadge in Step 1 to Record Acceptance</button>`
          }
        </div>
      </section>

      <section class="step-card ${agreement ? 'is-done' : ''}">
        <div class="step-num">${agreement ? '✓' : '5'}</div>
        <div>
          <h3>Earn your Steadwell badge &amp; verifiable agreement receipt</h3>
          <p class="sub">Recorded off-chain against your persistent HeartBadge ID with a deterministic SHA-256 agreement hash.</p>
          ${agreement ? `
            <div class="receipt-box">
              <div class="receipt-row"><span>Credential ID</span><strong class="mono">${esc(agreement.credentialId)}</strong></div>
              <div class="receipt-row"><span>Status</span><span class="pill ok">${esc(agreement.programStatus)}</span></div>
              <div class="receipt-row"><span>Schedule</span><span class="mono">${esc(agreement.commissionScheduleVersion)}</span></div>
              <div class="receipt-row"><span>SHA-256 Commitment</span><span class="mono" style="word-break:break-all;text-align:right">${esc(agreement.agreementHash)}</span></div>
            </div>
          ` : '<p class="notice" style="margin:0">Complete Step 4 while signed in with HeartBadge to generate your verifiable Steadwell participation receipt.</p>'}
        </div>
      </section>

      <section class="step-card ${connected && memberData?.links?.vanityUrl ? 'is-done' : ''}">
        <div class="step-num">6</div>
        <div>
          <h3>Activate your storefront, QR code &amp; vanity link</h3>
          <p class="sub">Share your clean link — buyers also just enter <strong class="mono">${esc(displayHandle)}</strong> on Hardware or Robotics checkout.</p>
          <div class="qr-panel">
            <div class="qr-wrap">${renderQrSvg(vanityUrl, 'Steadwell vanity referral QR')}</div>
            <div style="flex:1;min-width:210px;display:grid;gap:8px">
              <input id="start-vanity" class="input mono" readonly value="${esc(vanityUrl)}">
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn sm dark" data-start="copy-vanity">Copy Vanity URL</button>
                <a class="btn sm" href="${esc(vanityUrl)}" target="_blank" rel="noopener">Preview Storefront ↗</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="step-card ${enrolled ? 'is-done' : ''}">
        <div class="step-num">7</div>
        <div>
          <h3>Track your contributions &amp; HeartBadge Draw</h3>
          <p class="sub">Monitor attributed sales, pending settlements, product calculators, and push payouts into HeartBadge Draw.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <a class="btn primary" href="/ambassador/">Open Full Ambassador Dashboard →</a>
            <a class="btn dark" href="https://heartbadge.com/dashboard" target="_blank" rel="noopener">Open HeartBadge Draw ↗</a>
          </div>
        </div>
      </section>
    </div>
  `;
}

root.addEventListener('click', (e) => {
  const hbBtn = e.target.closest('[data-hb]');
  if (hbBtn) {
    const act = hbBtn.dataset.hb;
    if (act === 'start-pair') hbClient.startPair();
    else if (act === 'oidc') hbClient.startOidc('/start/');
    else if (act === 'passkey-login') hbClient.loginWithPasskey();
    return;
  }
  const sBtn = e.target.closest('[data-start]');
  if (sBtn) {
    if (sBtn.dataset.start === 'enroll') completeOnboarding();
    else if (sBtn.dataset.start === 'copy-vanity') {
      const inp = document.getElementById('start-vanity');
      if (inp) navigator.clipboard?.writeText(inp.value).then(() => { noticeMsg = 'Copied vanity link.'; render(); });
    }
  }
});

root.addEventListener('change', (e) => {
  const key = e.target.dataset?.chk;
  if (key && Object.hasOwn(checks, key)) {
    checks[key] = Boolean(e.target.checked);
    render();
  }
});

root.addEventListener('input', (e) => {
  if (e.target.id === 'hb-code-input') e.target.value = formatHeartCode(e.target.value);
  else if (e.target.id === 'start-handle-input') handleSyncDraft = e.target.value;
});

root.addEventListener('submit', (e) => {
  if (e.target.dataset?.hbForm === 'redeem') {
    e.preventDefault();
    const code = new FormData(e.target).get('code') || '';
    hbClient.redeemCode(String(code));
    return;
  }
  if (e.target.id === 'start-sync-handle') {
    e.preventDefault();
    syncStartHandle(handleSyncDraft);
  }
});

hbClient.onChange = (snap) => {
  if (snap.connected && snap.session?.method !== 'test_pass' && !memberData && !loading) {
    loadMemberState();
  } else {
    render();
  }
};

Promise.all([loadRegistry(), hbClient.init()]).then(([, snap]) => {
  if (snap?.connected && snap.session?.method !== 'test_pass') loadMemberState();
  else render();
});
