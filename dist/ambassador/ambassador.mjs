import { HeartBadgeShopClient, renderHeartBadgeConnectMarkup, formatHeartCode } from '../heartbadge-client.mjs?v=20261226amb1';
import { commissionLabels, referralLinks, commissionEstimate } from './model.mjs';
import { icon } from '../icons.mjs?v=20261226amb2';
import { renderQrSvg } from '../qr.mjs';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (cents) =>
  (Number(cents || 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const dateLabel = (value, monthOnly = false) => {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short', day: monthOnly ? undefined : 'numeric', year: 'numeric', timeZone: 'UTC',
  });
};

const hbClient = new HeartBadgeShopClient({ label: 'Steadwell Ambassador Dashboard' });
const root = document.getElementById('ambassador-app');
const isMember = (snap) => snap.connected && snap.session?.method !== 'test_pass';
let registry = null;
let registryLoading = true;
let data = null;
let pending = '';
let memberRequest = 0;
let errorMsg = '';
let noticeMsg = '';
let calcSku = 'cora-th-01';
let calcQty = 1;
let calcRobotPlan = 'turnkey';
let handleSyncDraft = '';
let heartCode = '';

async function fetchPublicRegistry() {
  registryLoading = true;
  try {
    const res = await fetch('/api/ambassador/registry');
    if (res.ok) registry = (await res.json()).registry;
  } catch {
    registry = null;
  } finally {
    registryLoading = false;
  }
}

// Only the shop's HeartBadge session identifies the member for reads and writes.
async function loadMember(action = 'refresh') {
  if (pending) return;
  const request = ++memberRequest;
  const body = action === 'accept' ? { accept: true }
    : action === 'sync' ? { action: 'sync_handle', handle: handleSyncDraft } : null;
  pending = action;
  errorMsg = noticeMsg = '';
  render();
  try {
    const res = await fetch('/api/member/ambassador', {
      credentials: 'same-origin',
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const json = await res.json().catch(() => null);
    if (request !== memberRequest) return;
    if (res.status === 401) {
      data = null;
      await hbClient.init();
    }
    if (!res.ok || !json?.totals || !Array.isArray(json.sales) || !(json.registry || json.policy)) {
      throw new Error(json?.error || 'Could not load your ambassador dashboard.');
    }
    data = json;
    if (action === 'accept') noticeMsg = 'Agreement accepted. Your receipt is available below.';
    if (action === 'sync') {
      handleSyncDraft = '';
      noticeMsg = 'Your HeartBadge username and referral links are up to date.';
    }
  } catch (err) {
    if (request === memberRequest) errorMsg = err.message;
  } finally {
    if (request === memberRequest) {
      pending = '';
      render();
    }
  }
}

const sections = {
  overview: ['Overview', 'layout'],
  sales: ['Sales history', 'chart'],
  catalog: ['Rates & calculator', 'calculator'],
  marketing: ['Sharing tools', 'link'],
  badge: ['Badge & agreements', 'receipt'],
  example: ['Example earnings', 'eye'],
};

function sidebar(active, member) {
  const pages = member ? ['overview', 'sales', 'catalog', 'marketing', 'badge'] : ['overview', 'catalog', 'example'];
  return `
    <div class="side-head">
      <a href="#overview" class="wordmark">
        <img src="/assets/mark.svg" alt="">
        <span>Steadwell<small>Ambassador Program</small></span>
      </a>
      <button class="mobile-only icon-btn" data-amb="close" aria-label="Close menu">${icon('close')}</button>
    </div>
    <nav class="side-nav" aria-label="Ambassador dashboard">
      <h2>Dashboard</h2>
      ${pages.map(key => `<a href="#${key}" ${key === active ? 'aria-current="page"' : ''}>${icon(sections[key][1])}${esc(sections[key][0])}</a>`).join('')}
      <h2>Resources</h2>
      <a href="/start/">${icon('layers')}Getting started</a>
      <a href="/legal/commissions/">${icon('case')}Commission schedule</a>
      ${member ? '' : `<a href="/legal/ambassador/">${icon('receipt')}Program agreement</a>`}
      <a href="/legal/transparency/">${icon('info')}Disclosures</a>
      <a href="mailto:partners@steadwell.solutions">${icon('mail')}Contact support</a>
    </nav>
    <div class="side-foot">
      <div class="identity">
        <span class="heart">${icon('heart', 17)}</span>
        <div><strong>${esc(member || 'HeartBadge')}</strong><small>${member ? 'Connected' : 'Signed out'}</small></div>
        ${member ? '<button data-amb="logout">Sign out</button>' : ''}
      </div>
    </div>`;
}

function shell(page, member, content) {
  const mobile = mobileLayout.matches;
  const menu = sidebar(page, member);
  return `
    <a class="skip" href="#main">Skip to content</a>
    ${mobile ? `<dialog id="menu" aria-label="Navigation"><div class="side">${menu}</div></dialog>` : `<aside class="side">${menu}</aside>`}
    <div class="workspace">
      <header class="top">
        <button class="mobile-only icon-btn" data-amb="menu" aria-label="Open menu" aria-haspopup="dialog">${icon('menu')}</button>
        <span class="crumb">${icon('layers', 17)} Programs ${icon('down', 15)}</span>
        <strong>Steadwell Ambassador</strong>
        <a href="/" class="store">${icon('shop', 17)}<span>Storefront</span>${icon('ext', 14)}</a>
      </header>
      <main id="main" tabindex="-1">${content}</main>
    </div>`;
}

function rateSummary(reg) {
  const labels = {
    retail: ['cube', 'Retail & Access', 'Hardware, accessories and Access'],
    workshop_studio: ['tablet', 'Workstations', 'VITA Edge, VITA Studio and Foundry'],
    robotics: ['bot', 'Robotics', 'RP1 and RP1 Pro, including deposits'],
  };
  const tiers = reg?.tiers?.filter(t => t.status !== 'excluded') || [];
  return `<section class="card rates">
    <h2>Commission rates</h2>
    <p class="sub">Rates apply to qualifying full-price sales.</p>
    ${tiers.length ? `<div class="tier-list">${tiers.map(t => {
      const [symbol, name, detail] = labels[t.id] || ['cube', t.label, t.summary];
      return `<div class="tier">
        <span class="tile">${icon(symbol, 21)}</span>
        <div><strong>${esc(name)}</strong><small>${esc(detail)}</small></div>
        <b>${t.status === 'live' ? esc(t.ratePercent) + '%' : 'Paused'}</b>
      </div>`;
    }).join('')}</div>` : unavailableRates()}
    <a class="more" href="#catalog">View products &amp; calculator ${icon('arrow', 17)}</a>
  </section>`;
}

function unavailableRates() {
  return registryLoading ? '<p role="status">Loading rates…</p>' : `<p class="sub">Rates are temporarily unavailable.
    <button class="more" data-amb="retry-rates">Try again</button></p>`;
}

function welcome(snap, reg) {
  const caps = snap.capabilities;
  const canSignIn = !snap.offlineMode && (caps.heartcodeEnabled || caps.oidcEnabled || (caps.passkeysEnabled && snap.browserSupportsPasskeys));
  return `
    <section class="welcome">
      <div>
        <h1>Ambassador dashboard</h1>
        <p>Share Steadwell products with your community and earn commissions on qualifying sales.</p>
        <a href="/start/">Get started as an ambassador ${icon('arrow', 17)}</a>
      </div>
    </section>
    <div class="welcome-grid">
      <section class="card connect">
        <h2><span class="heart">${icon('heart', 20)}</span>Sign in with HeartBadge</h2>
        <p class="sub">Access your referral link, QR code and sales history.</p>
        ${canSignIn
          ? renderHeartBadgeConnectMarkup(snap, { nextPath: '/ambassador/', heading: '', subtitle: '', esc })
          : '<p role="alert">HeartBadge sign-in is temporarily unavailable. <button class="more" data-amb="retry-auth">Try again</button></p>'}
      </section>
      ${rateSummary(reg)}
    </div>`;
}

function metrics(totals) {
  const stats = [
    ['chart', 'Referred sales', totals.attributedSalesCents, `${Number(totals.orderCount)} qualifying ${totals.orderCount === 1 ? 'sale' : 'sales'}`],
    ['case', 'Total commissions', totals.totalCommissionCents, 'Pending and credited'],
    ['clock', 'Pending', totals.pendingSettlementCents, 'Awaiting payment or credit'],
    ['check', 'Credited', totals.creditedCents, 'Already credited or settled'],
  ];
  return `<section class="metrics" aria-label="Earnings summary">${stats.map(([symbol, label, amount, detail]) =>
    `<div class="card metric"><span>${icon(symbol, 17)}${label}</span><strong>${usd(amount)}</strong><small>${detail}</small></div>`
  ).join('')}</section>`;
}

function example() {
  return `
    <div class="section-title"><h1>Example earnings</h1><a class="more" href="#overview">Back to overview ${icon('arrow', 16)}</a></div>
    <p class="notice">These sample figures illustrate how commissions appear. They are fictional and do not predict your earnings.</p>
    ${metrics({ attributedSalesCents: 842000, totalCommissionCents: 168400, pendingSettlementCents: 68400, creditedCents: 100000, orderCount: 4 })}
    <section class="card">
      <h2>How to read the totals</h2>
      <p>In this example, four sales totaling $8,420 earn a 20% commission of $1,684. Of that amount, $1,000 has been credited and $684 is still pending.</p>
      <a class="more" href="#catalog">Estimate a commission by product ${icon('arrow', 16)}</a>
    </section>`;
}

function estimateMarkup(estimate, entry) {
  return `
    <span>Estimated commission · ${esc(entry.ratePercent)}%</span>
    <strong>${usd(estimate.commission)}</strong>
    <small>On ${usd(estimate.subtotal)} before tax and shipping</small>`;
}

function catalog(reg) {
  const entries = reg?.entries || [];
  const options = entries.filter(e => commissionEstimate(reg, e));
  const entry = options.find(e => e.sku === calcSku) || options[0];
  const estimate = commissionEstimate(reg, entry, calcQty, calcRobotPlan);
  const exclusions = reg?.tiers?.find(t => t.status === 'excluded')?.summary;
  return `
    <div class="section-title">
      <h1>Rates &amp; calculator</h1>
      <a class="more" href="/legal/commissions/">Commission schedule ${icon('ext', 15)}</a>
    </div>
    ${!entries.length ? unavailableRates() : `
      ${entry ? `<section class="card">
        <h2>Commission calculator</h2>
        <div class="calculator">
          <div>
            <label for="calc-sku">Product</label>
            <select class="input" id="calc-sku">
              ${options.map(e => `<option value="${esc(e.sku)}" ${e === entry ? 'selected' : ''}>${esc(e.name)}${e.sku === 'steadwell-access' ? ' (annual)' : ''}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="calc-qty">Units</label>
            <input id="calc-qty" type="number" min="1" max="25" step="1" value="${calcQty}" class="input">
          </div>
          ${entry.depositCents ? `<div class="plans">
            ${[['turnkey', 'Full purchase'], ['deposit', 'Slot deposit']].map(([plan, label]) =>
              `<button class="btn sm" aria-pressed="${calcRobotPlan === plan}" data-robot-plan="${plan}">${label}</button>`
            ).join('')}
          </div>` : ''}
          <output for="calc-sku calc-qty" class="estimate">
            ${estimateMarkup(estimate, entry)}
          </output>
        </div>
      </section>` : '<p class="notice">New referral commissions are paused.</p>'}
      <section class="card ledger">
        <h2>Product catalog</h2>
        <p class="sub">${esc(exclusions ? 'Exclusions include ' + exclusions : 'Rates apply to qualifying full-price sales.')}</p>
        <table>
          <thead><tr><th>Product</th><th>Price</th><th>Rate</th><th>Per unit</th><th>Status</th></tr></thead>
          <tbody>${entries.map(e => {
            const live = commissionEstimate(reg, e);
            return `<tr>
              <td><strong>${esc(e.name)}</strong><small>${esc(e.notes)}</small></td>
              <td data-label="Price">${esc(e.priceLabel)}</td>
              <td data-label="Rate">${esc(e.ratePercent)}%</td>
              <td data-label="Per unit">${live ? `<strong>${usd(live.commission)}</strong>${e.sku === 'steadwell-access' ? ' / year' : ''}
                ${e.depositCents ? `<small>${usd(commissionEstimate(reg, e, 1, 'deposit').commission)} on deposit</small>` : ''}` : '—'}</td>
              <td data-label="Status"><span class="pill ${live ? 'ok' : ''}">${live ? 'Live' : e.excluded ? 'Excluded' : !e.priceCents ? 'Unpriced' : 'Paused'}</span></td>
            </tr>`;
          }).join('')}</tbody>
        </table>
      </section>`}
  `;
}

function linkRow(id, url, label) {
  return url ? `<div class="copy-row">
    <input class="input" id="${id}" aria-label="${label}" value="${esc(url)}" readonly>
    <button class="btn primary" data-copy-input="${id}">${icon('copy', 16)} Copy link</button>
  </div>` : '';
}

function referralCard() {
  const { vanityUrl } = referralLinks(data, location.origin);
  return `<section class="card referral">
    <div>
      <h2>Your referral link</h2>
      ${vanityUrl ? `<p class="sub">Share your link online or let someone scan your QR code in person.</p>
        ${linkRow('vanity-url', vanityUrl, 'Your referral link')}
        <div class="actions">
          <a class="more" href="#marketing">More sharing tools ${icon('arrow', 16)}</a>
          <a href="${esc(vanityUrl)}" class="more" target="_blank" rel="noopener">Test link ${icon('ext', 14)}</a>
        </div>` : '<p class="sub">Your link and QR code will appear here once your referral code or username is available.</p>'}
      ${data.needsHandleSync ? `
        <form id="sync-handle-form">
          <label for="sync-handle-input">Use your HeartBadge username in your link</label>
          <div class="copy-row">
            <input class="input" id="sync-handle-input" value="${esc(handleSyncDraft)}" placeholder="@username" required ${pending ? 'disabled' : ''}>
            <button class="btn" ${pending ? 'disabled' : ''}>${pending === 'sync' ? 'Syncing…' : 'Sync username'}</button>
          </div>
        </form>` : ''}
    </div>
    ${vanityUrl ? `<div class="referral-qr">
      <div id="qr-container">${renderQrSvg(vanityUrl, 'Steadwell referral QR code')}</div>
      <button class="more" data-amb="download-qr">${icon('download', 15)} Download QR</button>
    </div>` : ''}
  </section>`;
}

function marketing() {
  const { vanityUrl: vanity, queryUrl, roboticsUrl } = referralLinks(data, location.origin);
  if (!vanity) return `<h1>Sharing tools</h1><section class="card">
    <p class="sub">Set up your referral link to personalize your messages.</p>
    <a class="more" href="#overview">Go to overview ${icon('arrow', 16)}</a></section>`;
  const tag = data.shareParam ? `Or enter ${data.shareParam} at checkout.` : '';
  const snippets = [
    {
      title: 'Required disclosure',
      text: `Disclosure: I'm a Steadwell Ambassador and earn a commission on qualifying full-price hardware & robotics purchases through my link at no extra cost to you.`,
    },
    {
      title: 'CoRA TH-01 and Sound Pocket',
      text: `If you want local-first AI that actually stays in your room (CoRA TH-01 tablet or screenless Sound Pocket wearable), check out Steadwell Solutions: ${vanity}\n${tag}\n(Disclosure: I'm a Steadwell Ambassador and may earn a commission on qualifying full-price purchases — Steadwell Sight excluded.)`,
    },
    {
      title: 'VITA workstations',
      text: `Looking for a dedicated private AI computer for your office or creative studio? VITA Edge ($2,499) & VITA Studio ($4,199) run CoRA and Trellis locally on your own desk: ${vanity}\n${tag} (Ambassador disclosure: qualifying purchases earn me a commission; same price for you.)`,
    },
    {
      title: 'Robotics · RP1 and RP1 Pro',
      text: `Explore the open-source RoboParty Roboto 01 (RP1 or RP1 Pro) in the Steadwell Robotics 3D configurator. ${roboticsUrl}\n${tag} (Ambassador disclosure: I may earn a commission on qualifying full-price Robotics orders.)`,
    },
  ];
  return `
    <h1>Sharing tools</h1>
    <section class="card">
      <h2>Referral links</h2>
      <p class="sub">Use the short link on your <a href="#overview">overview</a> or send people directly to a storefront.</p>
      <label for="query-url">Shop</label>
      ${linkRow('query-url', queryUrl, 'Shop')}
      <label for="robotics-url">Robotics configurator</label>
      ${linkRow('robotics-url', roboticsUrl, 'Robotics configurator')}
    </section>
    <section class="card">
      <h2>Messages to share</h2>
      <p class="sub">Include a clear disclosure when sharing your link. <a href="/legal/transparency/">Read the disclosure standards</a>.</p>
      ${snippets.map((s, idx) => `
        <div class="snippet">
          <div class="snippet-head">
            <strong>${esc(s.title)}</strong>
            <button type="button" class="btn sm" data-copy-snippet="${idx}">Copy</button>
          </div>
          <p id="snippet-text-${idx}">${esc(s.text)}</p>
        </div>
      `).join('')}
    </section>
  `;
}

function salesHistory(recent = false) {
  const sales = recent ? data.sales.slice(0, 3) : data.sales;
  return `<section class="card ledger">
    <div class="section-title">
      ${recent ? '<h2>Recent sales</h2>' : '<h1>Sales history</h1>'}
      ${recent ? `<a class="more" href="#sales">View all sales ${icon('arrow', 16)}</a>`
        : `<button class="btn sm" data-amb="refresh" ${pending ? 'disabled' : ''}>${icon('reset', 15)} ${pending ? 'Refreshing…' : 'Refresh'}</button>`}
    </div>
    ${!recent ? '<p class="sub">Each sale or renewal shows the commission schedule that applied at checkout. Buyer details stay private.</p>' : ''}
    ${sales.length ? `<table>
      <thead><tr><th>Order</th><th>Items &amp; rates</th><th>Eligible sales</th><th>Commission</th><th>Status</th></tr></thead>
      <tbody>${sales.map(s => {
        const tone = ['credited', 'paid'].includes(s.status) ? 'ok'
          : ['needs_clawback', 'ineligible', 'reversed', 'settlement_review'].includes(s.status) ? 'danger' : 'pending';
        const date = s.kind === 'access_renewal' ? 'Access renewal · ' + dateLabel(s.periodStart, true) : dateLabel(s.attributedAt);
        const updated = s.hbReversedAt || s.hbCreditedAt;
        return `<tr>
          <td><strong>${esc(s.orderNumber)}</strong><small>${esc(date)}</small></td>
          <td data-label="Items &amp; rates">
            ${s.lines?.length ? s.lines.map(l => `<div>${esc(l.name)} · ${l.rateBps / 100}%${recent ? '' : ' (' + usd(l.commissionCents) + ')'}</div>`).join('') : `${s.rateBps / 100}%`}
            ${!recent && s.commissionScheduleVersion ? `<small>${esc(s.commissionScheduleVersion)}</small>` : ''}
          </td>
          <td data-label="Eligible sales">${usd(s.eligibleCents)}</td>
          <td data-label="Commission"><strong>${usd(s.commissionCents)}</strong></td>
          <td data-label="Status"><span class="pill ${tone}">${esc(commissionLabels[s.status] || s.status)}</span>
            ${!recent && updated ? `<small>${s.hbReversedAt ? 'Reversed' : 'Credited'} ${dateLabel(updated)}</small>` : ''}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>` : `<div class="empty">${icon('chart', 26)}<strong>No referred sales yet</strong>
      <span>Qualifying purchases will appear here when someone uses your referral link.</span></div>`}
  </section>`;
}

function agreements(reg, member) {
  const agreement = data.agreement;
  const policies = [
    ['ambassador', 'Ambassador agreement', reg.agreements?.agreementVersion],
    ['commissions', 'Commission schedule', reg.scheduleVersion],
    ['transparency', 'Disclosures and conduct', reg.agreements?.disclosurePolicyVersion],
    ['credentials', 'HeartBadge credentials'],
  ];
  return `
    <h1>Badge &amp; agreements</h1>
    <section class="card">
      <h2>Program terms</h2>
      <p class="sub">Review the current agreement, commission schedule and disclosure standards before accepting.</p>
      ${policies.map(([path, label, version]) => `<a class="policy" href="/legal/${path}/" target="_blank" rel="noopener">
        <span>${label}<small>${esc(version)}</small></span>${icon('ext', 16)}</a>`).join('')}
      ${!data.agreementCurrent && reg.enabled ? `<button class="btn primary" data-amb="accept" ${pending ? 'disabled' : ''}>
        ${pending === 'accept' ? 'Saving…' : agreement ? 'Accept updated terms' : 'Accept terms & join'}</button>` : ''}
    </section>
    ${agreement ? `<section class="card">
      <h2>Agreement receipt</h2>
      <dl>${[
        ['HeartBadge member', member], ['Credential ID', agreement.credentialId], ['Program status', agreement.programStatus],
        ['Agreement version', agreement.agreementVersion], ['Commission schedule', agreement.commissionScheduleVersion],
        ['Disclosure policy', agreement.disclosurePolicyVersion], ['Accepted', agreement.acceptedAt], ['SHA-256 hash', agreement.agreementHash],
      ].map(([key, value]) => `<div><dt>${key}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    </section>` : ''}`;
}

function memberPage(page, reg, member) {
  if (!data) return pending
    ? '<p class="loading" role="status">Loading your dashboard…</p>'
    : '<button class="btn" data-amb="refresh">Retry dashboard</button>';

  let notice = '';
  if (!reg.enabled) {
    notice = '<div class="notice">New referrals are paused. You can still review your prior activity.</div>';
  } else if (!data.agreementCurrent && page !== 'badge') {
    notice = `<div class="notice section-title">Review and accept the current ambassador terms.
      <a class="btn sm" href="#badge">Review terms ${icon('arrow', 15)}</a></div>`;
  }
  switch (page) {
    case 'sales': return salesHistory();
    case 'catalog': return catalog(reg);
    case 'marketing': return notice + marketing();
    case 'badge': return notice + agreements(reg, member);
    case 'example': return example();
    default: return `
      <div class="section-title">
        <h1>Overview</h1>
        ${!data.sales.length ? '<a class="more" href="#example">Example earnings</a>' : ''}
      </div>
      ${notice}
      ${metrics(data.totals)}
      ${referralCard()}
      ${salesHistory(true)}`;
  }
}

const mobileLayout = matchMedia('(max-width: 960px)');
function render() {
  const snap = hbClient.getSnapshot();
  const connected = isMember(snap);
  const reg = data?.registry || data?.policy || registry;
  const handle = data?.shareHandle;
  const member = connected && (handle && !/^HB-[FL]-/i.test(handle)
    ? '@' + handle.replace(/^@/, '') : snap.session.displayId || 'Member');
  const route = location.hash.slice(1);
  const page = Object.hasOwn(sections, route) && (connected || ['catalog', 'example'].includes(route)) ? route : 'overview';
  const content = connected ? memberPage(page, reg, member)
    : page === 'catalog' ? catalog(reg) : page === 'example' ? example() : welcome(snap, reg);
  const menuOpen = document.getElementById('menu')?.open;
  document.title = `${sections[page][0]} · Steadwell Ambassador`;
  root.innerHTML = shell(page, member, `
    ${errorMsg ? `<div class="alert err" role="alert">${esc(errorMsg)}</div>` : ''}
    ${noticeMsg ? `<div class="alert ok" role="status">${esc(noticeMsg)}</div>` : ''}
    ${content}
  `);
  if (menuOpen) document.getElementById('menu')?.showModal();
  const codeInput = document.getElementById('hb-code-input');
  if (codeInput) codeInput.value = heartCode;
}

async function copyText(button, source) {
  button.disabled = true;
  const label = button.innerHTML;
  try {
    await navigator.clipboard.writeText(source.value ?? source.textContent);
    button.textContent = 'Copied!';
  } catch {
    if (source.select) source.select();
    else window.getSelection().selectAllChildren(source);
    button.textContent = 'Copy manually';
  }
  setTimeout(() => {
    button.innerHTML = label;
    button.disabled = false;
  }, 1800);
}

function downloadQr() {
  const svg = document.querySelector('#qr-container svg');
  if (!svg) return;
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `steadwell-${(data?.shareParam || 'ambassador').replace(/[^a-zA-Z0-9_-]/g, '')}-qr.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

root.addEventListener('click', (e) => {
  if (e.target.closest('.skip')) {
    e.preventDefault();
    document.getElementById('main').focus();
    return;
  }
  const menu = document.getElementById('menu');
  if (menu && (e.target === menu || e.target.closest('a'))) menu.close();
  const button = e.target.closest('button');
  if (!button) return;
  const { hb, amb, copyInput, copySnippet, robotPlan } = button.dataset;
  if (hb === 'start-pair') hbClient.startPair();
  else if (hb === 'oidc') hbClient.startOidc('/ambassador/');
  else if (hb === 'passkey-login') hbClient.loginWithPasskey();
  else if (amb === 'menu') menu.showModal();
  else if (amb === 'close') menu.close();
  else if (amb === 'logout') {
    menu?.close();
    history.replaceState(null, '', location.pathname);
    hbClient.logout();
  } else if (amb === 'refresh' || amb === 'accept') loadMember(amb);
  else if (amb === 'retry-auth') hbClient.init();
  else if (amb === 'retry-rates') {
    fetchPublicRegistry().then(render);
    render();
  } else if (amb === 'download-qr') downloadQr();
  else if (copyInput) copyText(button, document.getElementById(copyInput));
  else if (copySnippet !== undefined) copyText(button, document.getElementById('snippet-text-' + copySnippet));
  else if (robotPlan) {
    calcRobotPlan = robotPlan;
    render();
    root.querySelector('[aria-pressed="true"]').focus();
  }
});

root.addEventListener('change', ({ target }) => {
  if (target.id === 'calc-sku') {
    calcSku = target.value;
    render();
    document.getElementById(target.id).focus({ preventScroll: true });
  } else if (target.id === 'calc-qty') {
    target.value = calcQty;
  }
});

root.addEventListener('input', ({ target }) => {
  if (target.id === 'hb-code-input') heartCode = target.value = formatHeartCode(target.value);
  else if (target.id === 'sync-handle-input') handleSyncDraft = target.value;
  else if (target.id === 'calc-qty') {
    calcQty = Math.max(1, Math.min(25, Math.trunc(Number(target.value)) || 1));
    const reg = data?.registry || data?.policy || registry;
    const sku = document.getElementById('calc-sku').value;
    const entry = reg.entries.find(e => e.sku === sku);
    root.querySelector('.estimate').innerHTML = estimateMarkup(commissionEstimate(reg, entry, calcQty, calcRobotPlan), entry);
  }
});

root.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.dataset.hbForm === 'redeem') hbClient.redeemCode(new FormData(e.target).get('code'));
  if (e.target.id === 'sync-handle-form') loadMember('sync');
});

window.addEventListener('hashchange', () => {
  noticeMsg = '';
  render();
  window.scrollTo(0, 0);
  document.getElementById('main').focus({ preventScroll: true });
});
mobileLayout.addEventListener('change', render);

hbClient.onChange = (snap) => {
  if (!isMember(snap)) {
    memberRequest++;
    data = null;
    handleSyncDraft = noticeMsg = errorMsg = pending = '';
  } else if (!data && !pending) {
    heartCode = '';
    return loadMember();
  }
  render();
};

fetchPublicRegistry().then(() => {
  // A slow registry response must not interrupt HeartCode entry or QR pairing.
  const rates = root.querySelector('.rates');
  if (rates) rates.outerHTML = rateSummary(registry);
  else if (!data && location.hash === '#catalog' && root.querySelector('main')) render();
});
hbClient.init();
