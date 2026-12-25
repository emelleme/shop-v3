import { HeartBadgeShopClient, formatHeartCode, renderHeartBadgeConnectMarkup } from '../heartbadge-client.mjs';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (cents) => ((cents || 0) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: (cents || 0) % 100 ? 2 : 0 });
const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

const TOKEN_KEY = 'steadwell.admin.token';
let token = sessionStorage.getItem(TOKEN_KEY) || '';
let tab = 'queue';
let filters = { q: '', status: 'all', fulfillment: 'all', mode: 'all' };
let state = { overview: null, orders: [], customers: [], promos: [], emails: null };
let selectedEmailId = 'order_confirmation';
let emailViewMode = 'html';
let toastTimer;
const hb = new HeartBadgeShopClient({ label: 'Steadwell Admin Console' });

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

async function api(path, opts = {}) {
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(path, {
    ...opts,
    credentials: 'same-origin',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      token = '';
    }
    showGate(data.error || 'Admin access required.');
    throw new Error(data.error || 'Unauthorized');
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function renderAdminGate() {
  const box = $('#hb-admin-gate');
  if (!box) return;
  const snap = hb.getSnapshot();
  if (snap.connected && snap.session && !snap.session.isAdmin) {
    const who = snap.session.handle || snap.session.displayId || 'member';
    box.innerHTML = `<div class="hb-denied-box">
      <h1 style="margin:0;font-size:1.45rem;letter-spacing:-.04em">Admin access restricted</h1>
      <div class="hb-alert is-err">Signed in via HeartBadge as <strong>@${esc(who.replace(/^@/, ''))}</strong>. Only authorized Steadwell admin accounts can unlock this console.</div>
      <p class="hb-sub">Looking for your personal orders, tracking numbers, or Sight prescription uploads? Manage them in your HeartBadge Member Hub.</p>
      <div class="hb-denied-actions">
        <a class="hb-btn hb-btn-primary" href="/#orders">Manage My Orders →</a>
        <button type="button" class="hb-btn hb-btn-secondary" data-hb="logout">Switch HeartBadge account</button>
      </div>
    </div>`;
    return;
  }
  box.innerHTML = renderHeartBadgeConnectMarkup(snap, {
    nextPath: '/admin',
    heading: 'Steadwell Admin · HeartBadge',
    subtitle: 'Connect an authorized HeartBadge admin account to manage orders, customer CRM, optical Rx sheets, promo codes, and email templates.',
    esc,
  });
}

function showGate(err = '') {
  $('#gate').hidden = false;
  $('#app').hidden = true;
  $('#bar-actions').hidden = true;
  $('#auth-error').textContent = err;
  renderAdminGate();
}

function showApp() {
  $('#gate').hidden = true;
  $('#app').hidden = false;
  $('#bar-actions').hidden = false;
  const pill = $('#admin-user-pill');
  if (pill) {
    if (hb.connected && hb.session) {
      const who = hb.session.handle || hb.session.displayId || 'admin';
      pill.textContent = `♥ @${who.replace(/^@/, '')} · Admin`;
      pill.hidden = false;
    } else if (token) {
      pill.textContent = 'API Token · Admin';
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }
}

async function loadAll() {
  const [overview, ordersData, customersData, promosData, emailsData] = await Promise.all([
    api('/api/admin/overview'),
    api('/api/admin/orders'),
    api('/api/admin/customers'),
    api('/api/admin/promos'),
    api('/api/admin/emails').catch(() => null),
  ]);
  state = {
    overview,
    orders: ordersData.orders || [],
    customers: customersData.customers || [],
    promos: promosData.promos || [],
    emails: emailsData,
  };
  const pill = $('#mode-pill');
  const mode = overview.readiness?.stripeMode;
  pill.textContent = mode ? `Stripe: ${mode}` : 'Stripe not set';
  pill.className = `pill ${mode === 'live' ? 'paid' : mode === 'test' ? 'test' : 'bad'}`;
  render();
}

function renderKpis() {
  const s = state.overview?.summary;
  if (!s) return;
  const skuLine = ['terminal', 'sight', 'sound', 'mic']
    .map((k) => `${k === 'terminal' ? 'TH-01' : k[0].toUpperCase() + k.slice(1)}: ${s.bySku?.[k] || 0}`)
    .join(' · ');
  $('#kpis').innerHTML = `
    <div class="kpi"><small>Net revenue</small><strong>${usd(s.revenueCents)}</strong><span>${usd(s.taxCents)} tax collected</span></div>
    <div class="kpi"><small>Paid orders</small><strong>${s.paidOrders}</strong><span>${s.pendingOrders} pending · ${s.refundedOrders} refunded</span></div>
    <div class="kpi"><small>Ready to ship</small><strong>${s.unfulfilledPaid}</strong><span>${s.processingOrders} processing · ${s.shippedOrders} shipped</span></div>
    <div class="kpi"><small>Customers</small><strong>${s.customersCount}</strong><span>${s.webhookEventsCount} webhook events</span></div>
    <div class="kpi"><small>Core units sold</small><strong style="font-size:1.02rem;padding-top:8px">${esc(skuLine)}</strong><span>TH-01 · Sight · Sound · Mic</span></div>
  `;
}

function filteredOrders() {
  return state.orders.filter((o) => {
    if (tab === 'queue' && !(o.status === 'paid' && ['unfulfilled', 'processing'].includes(o.fulfillment_status))) return false;
    if (tab === 'orders' && filters.status !== 'all' && o.status !== filters.status) return false;
    if (tab === 'orders' && filters.fulfillment !== 'all' && o.fulfillment_status !== filters.fulfillment) return false;
    if (filters.mode !== 'all' && o.stripe_mode !== filters.mode) return false;
    if (filters.q) {
      const hay = `${o.order_number} ${o.customer_email || ''} ${o.customer_name || ''} ${o.tracking_number || ''}`.toLowerCase();
      if (!hay.includes(filters.q.toLowerCase())) return false;
    }
    return true;
  });
}

function formatAddress(addr, name) {
  if (!addr) return 'No shipping address collected';
  return [name, addr.line1, addr.line2, `${addr.city || ''}${addr.state ? ', ' + addr.state : ''} ${addr.postal_code || ''}`.trim(), addr.country].filter(Boolean).join('\n');
}

function renderOrdersTable(rows) {
  if (!rows.length) return `<div class="table-wrap empty">${tab === 'queue' ? 'No paid orders waiting for fulfillment yet.' : 'No orders match these filters.'}</div>`;
  return `<div class="table-wrap"><table>
    <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Fulfillment</th><th>Created</th></tr></thead>
    <tbody>${rows.map((o) => {
      const hasLens = (o.items || []).some((i) => i.key === 'sight-lens' || i.sku === 'steadwell-sight-lens');
      const hasAccess = (o.items || []).some((i) => i.key === 'access' || String(i.sku || '').startsWith('steadwell-access'));
      return `<tr class="clickable" data-order-id="${esc(o.id)}">
      <td><strong class="mono">${esc(o.order_number)}</strong><br><span class="pill ${o.stripe_mode === 'live' ? 'paid' : 'test'}">${esc(o.stripe_mode)}</span>${hasLens ? ' <span class="pill ok">Rx Lens</span>' : ''}${hasAccess ? ' <span class="pill shipped">Access</span>' : ''}</td>
      <td>${esc(o.customer_name || o.shipping_name || 'Guest')}<br><span class="muted">${esc(o.customer_email || '—')}</span></td>
      <td>${(o.items || []).map((i) => esc(i.name)).join('<br>')}</td>
      <td><strong>${usd(o.total_cents)}</strong><br><span class="muted">tax ${usd(o.tax_cents)}</span></td>
      <td><span class="pill ${esc(o.status)}">${esc(o.status)}</span></td>
      <td><span class="pill ${esc(o.fulfillment_status)}">${esc(o.fulfillment_status)}</span>${o.tracking_number ? `<br><span class="mono muted">${esc(o.tracking_number)}</span>` : ''}</td>
      <td class="muted">${fmtDate(o.created_at)}</td>
    </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function renderCustomersTable() {
  const rows = state.customers.filter((c) => {
    if (!filters.q) return true;
    return `${c.email} ${c.name || ''} ${c.phone || ''} ${c.tags || ''}`.toLowerCase().includes(filters.q.toLowerCase());
  });
  if (!rows.length) return `<div class="table-wrap empty">Customers are added automatically when a Stripe checkout completes.</div>`;
  return `<div class="table-wrap"><table>
    <thead><tr><th>Customer</th><th>Phone</th><th>Orders</th><th>Lifetime spend</th><th>Tags</th><th>Last order</th></tr></thead>
    <tbody>${rows.map((c) => `<tr class="clickable" data-customer-id="${esc(c.id)}">
      <td><strong>${esc(c.name || c.email)}</strong><br><span class="muted">${esc(c.email)}</span></td>
      <td class="muted">${esc(c.phone || '—')}</td>
      <td>${c.order_count || 0}</td>
      <td><strong>${usd(c.lifetime_spent_cents)}</strong></td>
      <td class="muted">${esc(c.tags || '—')}</td>
      <td class="muted">${fmtDate(c.last_order_at)}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function renderReadiness() {
  const r = state.overview?.readiness;
  const catalog = state.overview?.catalog || [];
  return `<div class="grid-2">
    <div class="card">
      <h2 style="margin:0 0 12px">Launch &amp; Stripe readiness</h2>
      <div style="display:grid;gap:10px;font-size:.92rem">
        <div>Stripe API key: <span class="pill ${r.stripeSecretConfigured ? 'ok' : 'bad'}">${r.stripeSecretConfigured ? `Configured (${r.stripeMode})` : 'Missing'}</span></div>
        <div>Webhook secret: <span class="pill ${r.webhookSecretConfigured ? 'ok' : 'bad'}">${r.webhookSecretConfigured ? 'Configured' : 'Missing'}</span></div>
        <div>Tax code: <span class="mono">${esc(r.taxCode)}</span> (automatic tax enabled)</div>
        <div>Shipping countries: <span class="mono">${esc((r.allowedShippingCountries || []).join(', '))}</span></div>
        <div>Shipping policy: <span class="pill ok">${esc(r.shipping?.label || '$49 flat US shipping on orders over $299')}</span></div>
        <div>HeartBadge Connect: <span class="pill ${r.heartbadge?.heartcodeEnabled || r.heartbadge?.oidcEnabled ? 'ok' : 'test'}">${r.heartbadge?.heartcodeEnabled || r.heartbadge?.oidcEnabled ? `Active (${esc(r.heartbadge.rpId)})` : 'Add HEARTBADGE_RP_KEY'}</span></div>
        <div>Authorized admins: <span class="mono">${esc((r.heartbadge?.adminUsers || ['tank']).map((u) => '@' + u).join(', '))}</span></div>
        <div>Site URL: <span class="mono">${esc(r.siteUrl)}</span></div>
        <div>Webhook URL: <span class="mono">${esc(r.siteUrl)}/api/stripe/webhook</span></div>
      </div>
    </div>
    <div class="card">
      <h2 style="margin:0 0 12px">Active catalog (D1)</h2>
      <table><thead><tr><th>Item</th><th>Price</th><th>Stripe Price</th><th>Status</th></tr></thead>
      <tbody>${catalog.map((c) => `<tr>
        <td><strong>${esc(c.name)}</strong><br><span class="mono muted">${esc(c.sku || c.item_key)}</span></td>
        <td>${c.unit_amount_cents ? usd(c.unit_amount_cents) : 'Pending'}</td>
        <td class="mono muted">${esc(c.stripe_price_id || '—')}</td>
        <td><span class="pill ${c.active ? 'ok' : ''}">${c.active ? 'Live' : 'Hidden'}</span></td>
      </tr>`).join('')}</tbody></table>
    </div>
  </div>`;
}

function renderPromos() {
  const productOpts = [
    ['terminal', 'CoRA TH-01 ($499)'],
    ['sight', 'Steadwell Sight: Halo Edition ($499)'],
    ['sound', 'Steadwell Sound Pocket ($299)'],
    ['mic', 'Steadwell Bluetooth Mic ($35)'],
    ['edge', 'VITA Edge ($2,499)'],
    ['studio', 'VITA Studio ($4,199)'],
    ['foundry', 'Foundry GX1 ($4,299)'],
    ['pocket', 'Steadwell Pocket ($499)'],
    ['creator', 'Creator Pack ($299)'],
    ['rp1', 'Roboto 01 · RP1 ($45,000)'],
    ['rp1-pro', 'Roboto 01 · RP1 Pro ($55,000)'],
  ];
  return `<div class="grid-2">
    <div class="card">
      <h2 style="margin:0 0 12px">Active &amp; archived coupon codes</h2>
      ${state.promos.length ? `<table><thead><tr><th>Code</th><th>Product</th><th>Discount</th><th>Used</th><th>Status</th><th></th></tr></thead>
      <tbody>${state.promos.map((p) => `<tr>
        <td><strong class="mono">${esc(p.code)}</strong><br><span class="muted">${esc(p.label || '')}</span></td>
        <td class="mono">${esc(p.item_key)}</td>
        <td>${p.discount_type === 'percent_off' ? `${p.percent_off}% off` : `−${usd(p.amount_off_cents)}${p.target_price_cents != null ? `<br><span class="muted">→ ${usd(p.target_price_cents)}</span>` : ''}`}</td>
        <td>${p.times_redeemed || 0}${p.max_redemptions ? ` / ${p.max_redemptions}` : ''}</td>
        <td><span class="pill ${p.active ? 'ok' : ''}">${p.active ? 'Active' : 'Paused'}</span></td>
        <td><button class="btn ghost" data-toggle-promo="${esc(p.code)}" data-next-active="${p.active ? '0' : '1'}">${p.active ? 'Pause' : 'Enable'}</button></td>
      </tr>`).join('')}</tbody></table>` : '<p class="muted">No coupon codes created yet.</p>'}
    </div>
    <form id="new-promo-form" class="card form-grid">
      <h2 style="margin:0">Create product coupon</h2>
      <p class="muted" style="margin:0">Creates a product-scoped coupon &amp; promotion code in Stripe (live mode) and saves it to D1 immediately.</p>
      <div class="form-row">
        <label>Code<input name="code" required placeholder="FOUNDER37" style="text-transform:uppercase"></label>
        <label>Product<select name="itemKey">${productOpts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      </div>
      <div class="form-row">
        <label>Target price (USD)<input name="targetPriceDollars" type="number" step="0.01" min="0" placeholder="299"></label>
        <label>Or amount off (USD)<input name="amountOffDollars" type="number" step="0.01" min="0.01" placeholder="200"></label>
      </div>
      <div class="form-row">
        <label>Max redemptions (optional)<input name="maxRedemptions" type="number" min="1" placeholder="Unlimited"></label>
        <label>Label<input name="label" placeholder="Founder cost pricing"></label>
      </div>
      <button type="submit" class="btn primary wide">Create &amp; sync to Stripe</button>
    </form>
  </div>`;
}

function renderEmailsTab() {
  const templates = state.emails?.templates || [];
  const provider = state.emails?.provider || { configured: false, provider: 'none', fromEmail: 'orders@steadwell.solutions' };
  if (!templates.length) {
    return '<div class="card empty">Email templates endpoint unavailable on this host.</div>';
  }
  const active = templates.find((t) => t.id === selectedEmailId) || templates[0];
  selectedEmailId = active.id;
  const provLabel = provider.configured
    ? (provider.provider === 'cloudflare_email_sending' ? 'Cloudflare Email Sending' : 'Resend API')
    : 'Preview mode (bind env.EMAIL or RESEND_API_KEY to send)';
  return `<div class="email-layout">
    <div class="card" style="padding:16px;display:grid;gap:12px">
      <div>
        <strong>Transactional templates (${templates.length})</strong>
        <div style="margin-top:6px"><span class="pill ${provider.configured ? 'ok' : 'test'}">${esc(provLabel)}</span></div>
        <div class="muted" style="font-size:.8rem;margin-top:6px">From: <span class="mono">${esc(provider.fromEmail)}</span></div>
      </div>
      <div class="email-list">${templates.map((t) => `<button type="button" class="email-item${t.id === active.id ? ' active' : ''}" data-email-tpl="${esc(t.id)}">
        <strong>${esc(t.name)}</strong>
        <small>${esc(t.trigger)}</small>
      </button>`).join('')}</div>
    </div>
    <div class="card" style="display:grid;gap:14px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <h2 style="margin:0 0 4px">${esc(active.name)}</h2>
          <div class="muted" style="font-size:.86rem"><strong>Subject:</strong> ${esc(active.subject)}</div>
          <div class="muted" style="font-size:.82rem"><strong>Trigger:</strong> ${esc(active.trigger)} · Audience: ${esc(active.audience)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn ${emailViewMode === 'html' ? 'primary' : 'ghost'}" data-email-view="html">HTML</button>
          <button type="button" class="btn ${emailViewMode === 'text' ? 'primary' : 'ghost'}" data-email-view="text">Plain text</button>
          <button type="button" class="btn ghost" data-email-copy="html">Copy HTML</button>
          <button type="button" class="btn ghost" data-email-copy="text">Copy Text</button>
        </div>
      </div>
      ${emailViewMode === 'html'
        ? `<iframe class="email-frame" sandbox="" title="${esc(active.name)} preview" srcdoc="${esc(active.html)}"></iframe>`
        : `<pre class="email-text">${esc(active.text)}</pre>`}
      <form id="send-test-email-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);padding-top:14px">
        <input name="to" type="email" required placeholder="Send test preview to email@domain.com" style="flex:1;min-width:220px">
        <input type="hidden" name="templateId" value="${esc(active.id)}">
        <button type="submit" class="btn primary">Send test email</button>
      </form>
    </div>
  </div>`;
}

function renderControls() {
  if (tab === 'readiness' || tab === 'promos' || tab === 'emails') { $('#controls').innerHTML = ''; return; }
  if (tab === 'customers') {
    $('#controls').innerHTML = `<input id="q-input" value="${esc(filters.q)}" placeholder="Search customers by name, email, phone, or tag">`;
    return;
  }
  $('#controls').innerHTML = `
    <input id="q-input" value="${esc(filters.q)}" placeholder="Search order #, email, name, or tracking #">
    <select id="mode-filter">
      <option value="all" ${filters.mode === 'all' ? 'selected' : ''}>All modes</option>
      <option value="live" ${filters.mode === 'live' ? 'selected' : ''}>Live only</option>
      <option value="test" ${filters.mode === 'test' ? 'selected' : ''}>Test only</option>
    </select>
    ${tab === 'orders' ? `
      <select id="status-filter">
        ${['all', 'paid', 'po_requested', 'pending', 'payment_failed', 'expired', 'refunded'].map((s) => `<option value="${s}" ${filters.status === s ? 'selected' : ''}>Payment: ${s}</option>`).join('')}
      </select>
      <select id="fulfillment-filter">
        ${['all', 'unfulfilled', 'processing', 'shipped', 'delivered', 'canceled'].map((s) => `<option value="${s}" ${filters.fulfillment === s ? 'selected' : ''}>Fulfillment: ${s}</option>`).join('')}
      </select>
    ` : ''}
  `;
}

function render() {
  renderKpis();
  $$('.tabs button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  renderControls();
  if (tab === 'queue' || tab === 'orders') $('#content').innerHTML = renderOrdersTable(filteredOrders());
  else if (tab === 'customers') $('#content').innerHTML = renderCustomersTable();
  else if (tab === 'promos') $('#content').innerHTML = renderPromos();
  else if (tab === 'emails') $('#content').innerHTML = renderEmailsTab();
  else $('#content').innerHTML = renderReadiness();
}

function renderOpticalLensSheet(order) {
  const lens = order.build?.sightLens;
  const agent = order.build?.opticalAgentOrder;
  if (!lens && !agent) return '';
  const rxMode = lens?.rxMode || agent?.rxMode || 'none';
  const pkgName = agent?.lensPackage ? `${agent.lensPackage.name} (${agent.lensPackage.index})` : (lens?.packageId || '—');
  const addonTxt = agent?.addon?.label || lens?.addonId || 'Clear';
  const rxBody = (() => {
    if (rxMode === 'none') return '<p class="muted" style="margin:6px 0 0">Non-Prescription (0.00 plano optical cut lenses)</p>';
    if (rxMode === 'readers') return `<p style="margin:6px 0 0"><strong>Ready Readers:</strong> ${esc(lens?.readerPower || agent?.readerPower || '—')} (equal power both eyes)</p>`;
    if (rxMode === 'send_later') return '<p style="margin:6px 0 0"><span class="pill test">Awaiting Rx</span> Customer selected “Send later” — follow up by email before ordering lenses.</p>';
    if (rxMode === 'upload') {
      const f = lens?.rxFile;
      return `<div style="margin-top:8px;display:grid;gap:6px">
        <div><strong>Uploaded Rx file:</strong> ${esc(f?.name || agent?.rxFile?.name || 'Attached')}</div>
        ${f?.dataUrl && f.type?.startsWith('image/') ? `<img src="${f.dataUrl}" alt="Customer prescription" style="max-width:260px;max-height:180px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff">` : ''}
        ${f?.dataUrl ? `<a class="btn ghost" style="width:fit-content" href="${f.dataUrl}" download="${esc(f.name || 'prescription')}">Download Rx file</a>` : ''}
        ${lens?.birthYear || lens?.pd !== 'None' ? `<div class="muted">Birth Year: ${esc(lens?.birthYear || '—')} · PD: ${esc(lens?.pd || '—')}</div>` : ''}
      </div>`;
    }
    const od = lens?.od || agent?.prescription?.od || {};
    const os = lens?.os || agent?.prescription?.os || {};
    const pdTxt = lens?.dualPd
      ? `Dual PD: OD ${esc(lens.pdRight)} / OS ${esc(lens.pdLeft)}`
      : `Single PD: ${esc(lens?.pd || agent?.prescription?.pd?.single || '—')}`;
    const prism = lens?.prism || agent?.prescription?.prism?.enabled;
    const pOd = lens?.prismOd || agent?.prescription?.prism?.od || {};
    const pOs = lens?.prismOs || agent?.prescription?.prism?.os || {};
    return `<div style="margin-top:8px;display:grid;gap:8px">
      <div class="muted">Birth Year: <strong>${esc(lens?.birthYear || agent?.patient?.birthYear || '—')}</strong> · Gender: <strong>${esc(lens?.gender || agent?.patient?.gender || '—')}</strong> · ${pdTxt}</div>
      <table style="font-size:.82rem">
        <thead><tr><th>Eye</th><th>SPH</th><th>CYL</th><th>Axis</th><th>ADD</th></tr></thead>
        <tbody>
          <tr><td><strong>OD (Right)</strong></td><td>${esc(od.sph || 'None')}</td><td>${esc(od.cyl || 'None')}</td><td>${od.axis && od.axis !== 'None' ? esc(od.axis) + '°' : 'None'}</td><td>${esc(od.add || 'None')}</td></tr>
          <tr><td><strong>OS (Left)</strong></td><td>${esc(os.sph || 'None')}</td><td>${esc(os.cyl || 'None')}</td><td>${os.axis && os.axis !== 'None' ? esc(os.axis) + '°' : 'None'}</td><td>${esc(os.add || 'None')}</td></tr>
        </tbody>
      </table>
      ${prism ? `<table style="font-size:.82rem">
        <thead><tr><th>Prism (+$19)</th><th>Vertical</th><th>Base V</th><th>Horizontal</th><th>Base H</th></tr></thead>
        <tbody>
          <tr><td><strong>OD (Right)</strong></td><td>${esc(pOd.v || 'None')}</td><td>${esc(pOd.baseV || 'None')}</td><td>${esc(pOd.h || 'None')}</td><td>${esc(pOd.baseH || 'None')}</td></tr>
          <tr><td><strong>OS (Left)</strong></td><td>${esc(pOs.v || 'None')}</td><td>${esc(pOs.baseV || 'None')}</td><td>${esc(pOs.h || 'None')}</td><td>${esc(pOs.baseH || 'None')}</td></tr>
        </tbody>
      </table>` : ''}
    </div>`;
  })();

  return `<div class="card" style="margin:14px 0;background:#f5faf6;border-color:#c9decb">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div>
        <strong>Optical Fulfillment · Brilliant Labs Cut Lens Halo</strong>
        <div class="muted" style="font-size:.82rem">Autonomous partner: smartbuyglasses.com · Single-package bundle</div>
      </div>
      <button type="button" class="btn ghost" id="copy-lens-json">Copy Agent JSON</button>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:.86rem">
      <span class="pill ok">${esc(agent?.usageLabel || lens?.usage || 'Custom')}</span>
      <span class="pill">${esc(pkgName)}</span>
      <span class="pill">${esc(addonTxt)}</span>
      ${lens?.arCoating ? '<span class="pill">AR + Scratch (+$10)</span>' : ''}
      ${lens?.prism ? '<span class="pill">Prism (+$19)</span>' : ''}
    </div>
    ${rxBody}
    ${lens?.notes ? `<p class="muted" style="margin:8px 0 0;font-size:.84rem"><strong>Customer notes:</strong> ${esc(lens.notes)}</p>` : ''}
  </div>`;
}

async function openOrder(id) {
  const data = await api(`/api/admin/orders/${encodeURIComponent(id)}`);
  const { order, events } = data;
  const addrText = formatAddress(order.shippingAddress, order.shipping_name || order.customer_name);
  const opticalSheetHtml = renderOpticalLensSheet(order);
  const accessSub = order.build?.accessSubscription;
  const accessSheetHtml = accessSub
    ? `<div class="card" style="margin:10px 0;background:#eef6fa;border-color:#c4dce9;padding:14px 16px">
        <strong>Steadwell Access · Private Cloud Subscription</strong>
        <div class="muted" style="margin-top:4px">${esc(accessSub.label)} · Billed ${esc(accessSub.interval)}ly via Stripe</div>
      </div>`
    : '';
  $('#drawer-body').innerHTML = `<div class="drawer-inner">
    <div class="drawer-head">
      <div>
        <h2 id="drawer-title" class="mono">${esc(order.order_number)}</h2>
        <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
          <span class="pill ${esc(order.status)}">${esc(order.status)}</span>
          <span class="pill ${esc(order.fulfillment_status)}">${esc(order.fulfillment_status)}</span>
          <span class="pill ${order.stripe_mode === 'live' ? 'paid' : 'test'}">${esc(order.stripe_mode)}</span>
        </div>
      </div>
      <button class="btn ghost" id="close-drawer">Close</button>
    </div>
    <div class="grid-2">
      <div>
        <strong>Customer</strong>
        <p class="muted" style="margin:6px 0">${esc(order.customer_name || 'Guest')}<br>${esc(order.customer_email || '—')}<br>${esc(order.customer_phone || 'No phone')}</p>
        <strong>Shipping address</strong>
        <div class="addr" id="ship-addr">${esc(addrText)}</div>
        <button class="btn ghost" style="margin-top:8px" id="copy-addr">Copy address</button>
      </div>
      <div>
        <strong>Order items</strong>
        <div style="display:grid;gap:8px;margin-top:6px">${(order.items || []).map((i) => `<div style="display:flex;justify-content:space-between"><span>${esc(i.name)} × ${i.quantity}</span><strong>${usd(i.unitAmountCents * i.quantity)}</strong></div>`).join('')}</div>
        <hr style="border:0;border-top:1px solid var(--line);margin:12px 0">
        <div style="display:grid;gap:4px;font-size:.9rem">
          <div style="display:flex;justify-content:space-between"><span>Subtotal</span><span>${usd(order.subtotal_cents)}</span></div>
          ${order.discount_cents ? `<div style="display:flex;justify-content:space-between"><span>Discount${order.promo_code ? ` (${esc(order.promo_code)})` : ''}</span><span>−${usd(order.discount_cents)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between"><span>Shipping</span><span>${order.shipping_cents ? usd(order.shipping_cents) : 'Free'}</span></div>
          <div style="display:flex;justify-content:space-between"><span>Tax</span><span>${usd(order.tax_cents)}</span></div>
          <div style="display:flex;justify-content:space-between"><strong>Total</strong><strong>${usd(order.total_cents)}</strong></div>
        </div>
        ${order.purpose || order.purpose_note ? `<p class="muted" style="margin-top:10px"><strong>Purpose:</strong> ${esc([order.purpose, order.purpose_note].filter(Boolean).join(' · '))}</p>` : ''}
      </div>
    </div>
    ${accessSheetHtml}
    ${opticalSheetHtml}
    <form id="fulfill-form" class="form-grid" data-id="${esc(order.id)}">
      <div class="form-row">
        <label>Fulfillment status
          <select name="fulfillmentStatus">
            ${['unfulfilled', 'processing', 'shipped', 'delivered', 'canceled'].map((s) => `<option value="${s}" ${order.fulfillment_status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </label>
        <label>Carrier
          <input name="trackingCarrier" value="${esc(order.tracking_carrier || '')}" placeholder="UPS, USPS, FedEx">
        </label>
      </div>
      <div class="form-row">
        <label>Tracking number
          <input name="trackingNumber" value="${esc(order.tracking_number || '')}" placeholder="1Z...">
        </label>
        <label>Tracking URL
          <input name="trackingUrl" value="${esc(order.tracking_url || '')}" placeholder="https://...">
        </label>
      </div>
      <label>Internal notes
        <textarea name="internalNotes" rows="3" placeholder="Serial numbers, packing notes, follow-ups">${esc(order.internal_notes || '')}</textarea>
      </label>
      <button type="submit" class="btn primary wide">Save fulfillment update</button>
    </form>
    <div class="timeline">
      <strong>Timeline</strong>
      ${events.length ? events.map((e) => `<div class="event"><span><strong>${esc(e.summary)}</strong></span><small>${esc(e.actor)} · ${esc(e.event_type)} · ${fmtDate(e.created_at)}</small></div>`).join('') : '<p class="muted">No events logged yet.</p>'}
    </div>
  </div>`;
  $('#drawer').showModal();
  $('#close-drawer').onclick = () => $('#drawer').close();
  $('#copy-addr').onclick = () => navigator.clipboard?.writeText(addrText).then(() => toast('Shipping address copied.'));
  const copyLensBtn = $('#copy-lens-json');
  if (copyLensBtn) {
    copyLensBtn.onclick = () => {
      const payload = {
        orderNumber: order.order_number,
        customer: { name: order.customer_name || order.shipping_name || null, email: order.customer_email || null },
        ...(order.build?.opticalAgentOrder || { sightLens: order.build?.sightLens }),
      };
      navigator.clipboard?.writeText(JSON.stringify(payload, null, 2)).then(() => toast('Optical agent JSON copied.'));
    };
  }
  $('#fulfill-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const fd = new FormData(ev.currentTarget);
      await api(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      toast('Order updated.');
      await loadAll();
      await openOrder(order.id);
    } catch (err) {
      toast(err.message);
    }
  };
}

function openCustomer(id) {
  const c = state.customers.find((x) => x.id === id);
  if (!c) return;
  $('#drawer-body').innerHTML = `<div class="drawer-inner">
    <div class="drawer-head">
      <div><h2 id="drawer-title">${esc(c.name || c.email)}</h2><p class="muted">${esc(c.email)} · ${esc(c.phone || 'No phone')}</p></div>
      <button class="btn ghost" id="close-drawer">Close</button>
    </div>
    <p><strong>${c.order_count || 0}</strong> paid orders · <strong>${usd(c.lifetime_spent_cents)}</strong> lifetime spend · Last order ${fmtDate(c.last_order_at)}</p>
    <form id="cust-form" class="form-grid">
      <label>Tags (comma separated)
        <input name="tags" value="${esc(c.tags || '')}" placeholder="vip, beta, press">
      </label>
      <label>CRM notes
        <textarea name="notes" rows="4" placeholder="Support context, outreach notes">${esc(c.notes || '')}</textarea>
      </label>
      <button type="submit" class="btn primary wide">Save customer</button>
    </form>
  </div>`;
  $('#drawer').showModal();
  $('#close-drawer').onclick = () => $('#drawer').close();
  $('#cust-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const fd = new FormData(ev.currentTarget);
      await api(`/api/admin/customers/${encodeURIComponent(c.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      toast('Customer updated.');
      $('#drawer').close();
      await loadAll();
    } catch (err) {
      toast(err.message);
    }
  };
}

function exportCsv() {
  const rows = filteredOrders();
  const cols = ['order_number', 'stripe_mode', 'status', 'fulfillment_status', 'customer_name', 'customer_email', 'customer_phone', 'items', 'subtotal_usd', 'shipping_usd', 'tax_usd', 'total_usd', 'tracking_carrier', 'tracking_number', 'created_at'];
  const lines = [cols.join(',')];
  for (const o of rows) {
    lines.push([
      o.order_number,
      o.stripe_mode,
      o.status,
      o.fulfillment_status,
      o.customer_name || '',
      o.customer_email || '',
      o.customer_phone || '',
      (o.items || []).map((i) => `${i.name} x${i.quantity}`).join('; '),
      ((o.subtotal_cents || 0) / 100).toFixed(2),
      ((o.shipping_cents || 0) / 100).toFixed(2),
      ((o.tax_cents || 0) / 100).toFixed(2),
      ((o.total_cents || 0) / 100).toFixed(2),
      o.tracking_carrier || '',
      o.tracking_number || '',
      o.created_at,
    ].map(csvCell).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `steadwell-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

$('#auth-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  token = $('#token-input').value.trim();
  if (!token) return;
  try {
    await loadAll();
    sessionStorage.setItem(TOKEN_KEY, token);
    showApp();
  } catch (err) {
    showGate(err.message);
  }
});
$('#signout-btn').onclick = async () => {
  sessionStorage.removeItem(TOKEN_KEY);
  token = '';
  await hb.logout();
  showGate();
};
$('#refresh-btn').onclick = () => loadAll().then(() => toast('Refreshed.')).catch((e) => toast(e.message));
$('#export-btn').onclick = exportCsv;
document.addEventListener('click', (ev) => {
  const hbBtn = ev.target.closest('button[data-hb]');
  if (hbBtn) {
    const act = hbBtn.dataset.hb;
    if (act === 'start-pair') hb.startPair();
    else if (act === 'oidc') hb.startOidc('/admin');
    else if (act === 'passkey-login') hb.loginWithPasskey();
    else if (act === 'logout') hb.logout().then(() => showGate());
    return;
  }
  const t = ev.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; render(); return; }
  const orderRow = ev.target.closest('[data-order-id]');
  if (orderRow) { openOrder(orderRow.dataset.orderId).catch((e) => toast(e.message)); return; }
  const custRow = ev.target.closest('[data-customer-id]');
  if (custRow) { openCustomer(custRow.dataset.customerId); return; }
  const togglePromo = ev.target.closest('[data-toggle-promo]');
  if (togglePromo) {
    const code = togglePromo.dataset.togglePromo;
    const active = togglePromo.dataset.nextActive === '1';
    api(`/api/admin/promos/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify({ active }) })
      .then(() => loadAll())
      .then(() => toast(`${code} ${active ? 'enabled' : 'paused'}.`))
      .catch((e) => toast(e.message));
    return;
  }
  const emailTpl = ev.target.closest('[data-email-tpl]');
  if (emailTpl) { selectedEmailId = emailTpl.dataset.emailTpl; render(); return; }
  const emailView = ev.target.closest('[data-email-view]');
  if (emailView) { emailViewMode = emailView.dataset.emailView; render(); return; }
  const emailCopy = ev.target.closest('[data-email-copy]');
  if (emailCopy) {
    const active = (state.emails?.templates || []).find((t) => t.id === selectedEmailId);
    if (active) {
      const content = emailCopy.dataset.emailCopy === 'text' ? active.text : active.html;
      navigator.clipboard?.writeText(content).then(() => toast(`Copied ${active.name} (${emailCopy.dataset.emailCopy.toUpperCase()}).`));
    }
    return;
  }
  if (ev.target === $('#drawer')) $('#drawer').close();
});
document.addEventListener('submit', (ev) => {
  if (ev.target.dataset?.hbForm === 'redeem') {
    ev.preventDefault();
    const code = new FormData(ev.target).get('code') || '';
    hb.redeemCode(String(code));
    return;
  }
  if (ev.target.id === 'send-test-email-form') {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    api('/api/admin/emails', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) })
      .then((res) => toast(res.sent ? `Test email sent via ${res.provider}.` : (res.reason || 'Preview mode — bind env.EMAIL to send.')))
      .catch((e) => toast(e.message));
    return;
  }
  if (ev.target.id !== 'new-promo-form') return;
  ev.preventDefault();
  const fd = new FormData(ev.target);
  api('/api/admin/promos', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) })
    .then(() => loadAll())
    .then(() => toast('Coupon code created and synced.'))
    .catch((e) => toast(e.message));
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'hb-code-input') { ev.target.value = formatHeartCode(ev.target.value); return; }
  if (ev.target.id === 'q-input') { filters.q = ev.target.value; $('#content').innerHTML = tab === 'customers' ? renderCustomersTable() : renderOrdersTable(filteredOrders()); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'mode-filter') { filters.mode = ev.target.value; render(); }
  if (ev.target.id === 'status-filter') { filters.status = ev.target.value; render(); }
  if (ev.target.id === 'fulfillment-filter') { filters.fulfillment = ev.target.value; render(); }
});

hb.onChange = (snap) => {
  if (snap.connected && snap.session?.isAdmin && $('#app').hidden) {
    loadAll().then(showApp).catch((e) => showGate(e.message));
    return;
  }
  if ($('#app').hidden) renderAdminGate();
};

(async () => {
  const snap = await hb.init();
  if (snap.connected && snap.session?.isAdmin) {
    try {
      await loadAll();
      showApp();
      return;
    } catch (err) {
      showGate(err.message);
      return;
    }
  }
  if (token) {
    try {
      await loadAll();
      showApp();
      return;
    } catch {}
  }
  showGate();
  if (!snap.connected && snap.capabilities?.heartcodeEnabled && !snap.offlineMode) {
    hb.startPair();
  }
})();
