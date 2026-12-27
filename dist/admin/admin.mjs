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
const formatIdentity = (raw) => {
  const clean = String(raw || '').trim().replace(/^@+/, '');
  if (!clean) return 'member';
  if (/^HB-/i.test(clean)) return clean;
  if (/^mr_[0-9a-f]{12,}$/i.test(clean)) return `${clean.slice(0, 7)}…${clean.slice(-4)}`;
  return `@${clean}`;
};
const safeDataUrl = (url) => {
  const s = String(url || '').trim();
  return /^data:(image\/(?:png|jpeg|jpg|webp|gif)|application\/pdf);base64,/i.test(s) ? s : '';
};
const safeHttpUrl = (url) => {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
};
const guessTrackingUrl = (carrier, number) => {
  const c = String(carrier || '').trim().toLowerCase();
  const n = encodeURIComponent(String(number || '').trim());
  if (!n) return '';
  if (c.includes('ups')) return `https://www.ups.com/track?tracknum=${n}`;
  if (c.includes('usps')) return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`;
  if (c.includes('fedex')) return `https://www.fedex.com/fedextrack/?trknbr=${n}`;
  if (c.includes('dhl')) return `https://www.dhl.com/en/express/tracking.html?AWB=${n}`;
  return '';
};
const stripeDashLink = (order) => {
  const prefix = order.stripe_mode === 'test' ? 'https://dashboard.stripe.com/test' : 'https://dashboard.stripe.com';
  if (order.stripe_payment_intent_id) return `${prefix}/payments/${encodeURIComponent(order.stripe_payment_intent_id)}`;
  if (order.stripe_session_id) return `${prefix}/checkout/sessions/${encodeURIComponent(order.stripe_session_id)}`;
  return '';
};

const TOKEN_KEY = 'steadwell.admin.token';
let token = sessionStorage.getItem(TOKEN_KEY) || '';
let tab = 'queue';
let queueSegment = 'all';
let messageSegment = 'all';
let filters = { q: '', status: 'all', fulfillment: 'all', mode: 'all' };
let promoDiscountType = 'fixed_amount';
let state = { overview: null, orders: [], customers: [], promos: [], emails: null, messagesInbox: [], messagesCounts: { total: 0, awaitingSteadwell: 0, awaitingMember: 0, resolved: 0 }, hbHealth: null, syncedAt: null };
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
    const who = formatIdentity(snap.session.handle || snap.session.displayId || 'member');
    box.innerHTML = `<div class="hb-denied-box">
      <h1 style="margin:0;font-size:1.45rem;letter-spacing:-.04em">Admin access restricted</h1>
      <div class="hb-alert is-err">Signed in via HeartBadge as <strong>${esc(who)}</strong>. Only authorized Steadwell admin accounts can unlock this console.</div>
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
    subtitle: 'Connect an authorized HeartBadge admin account to manage orders, customer CRM, optical Rx sheets, robotics builds, promo codes, and emails.',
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
      const who = formatIdentity(hb.session.handle || hb.session.displayId || 'admin');
      pill.textContent = `♥ ${who} · Admin`;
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
  const [overview, ordersData, customersData, promosData, emailsData, messagesData, ambassadorsData, hbHealth] = await Promise.all([
    api('/api/admin/overview'),
    api('/api/admin/orders'),
    api('/api/admin/customers'),
    api('/api/admin/promos'),
    api('/api/admin/emails').catch(() => null),
    api('/api/admin/messages').catch(() => null),
    api('/api/admin/ambassadors').catch(() => null),
    fetch('/api/heartbadge/health', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  state = {
    overview,
    orders: ordersData.orders || [],
    customers: customersData.customers || [],
    promos: promosData.promos || [],
    emails: emailsData,
    ambassadors: ambassadorsData,
    messagesInbox: messagesData?.threads || [],
    messagesCounts: messagesData?.counts || { total: 0, awaitingSteadwell: 0, awaitingMember: 0, resolved: 0 },
    hbHealth,
    syncedAt: new Date().toISOString(),
  };
  const pill = $('#mode-pill');
  const mode = overview.readiness?.stripeMode;
  pill.textContent = mode ? `Stripe: ${mode}` : 'Stripe not set';
  pill.className = `pill ${mode === 'live' ? 'paid' : mode === 'test' ? 'test' : 'bad'}`;
  const synced = $('#last-synced');
  if (synced) {
    synced.textContent = `Synced ${fmtDate(state.syncedAt)} · ${state.orders.length} total order${state.orders.length === 1 ? '' : 's'} · ${overview.readiness?.email?.configured ? `Email: ${overview.readiness.email.provider === 'cloudflare_email_sending' ? 'Cloudflare' : 'Resend'}` : 'Email: preview mode'}`;
  }
  render();
}

function isQueueOrder(o) {
  if (o.status === 'po_requested') return true;
  if (o.status === 'paid' && ['unfulfilled', 'processing'].includes(o.fulfillment_status)) return true;
  return false;
}

function queueCounts() {
  const active = state.orders.filter(isQueueOrder);
  return {
    all: active.length,
    shipping: active.filter((o) => o.status === 'paid' && !o.meta?.isRobotics && ['unfulfilled', 'processing'].includes(o.fulfillment_status)).length,
    missing_addr: active.filter((o) => o.meta?.hasShippable !== false && !o.meta?.addressComplete).length,
    optical: active.filter((o) => o.meta?.hasSightLens).length,
    robotics: active.filter((o) => o.meta?.isRobotics || o.status === 'po_requested').length,
    subscriptions: state.orders.filter((o) => o.status === 'paid' && o.meta?.hasAccess).length,
  };
}

function setBadge(id, count, hideZero = true) {
  const el = $(`#${id}`);
  if (!el) return;
  el.textContent = String(count);
  el.hidden = hideZero ? count <= 0 : false;
}

function renderKpis() {
  const s = state.overview?.summary;
  if (!s) return;
  const actionCount = (s.unfulfilledPaid || 0) + (s.processingOrders || 0) + (s.poRequestedOrders || 0);
  const subParts = [];
  if (s.pendingOrders) subParts.push(`${s.pendingOrders} pending`);
  if (s.poRequestedOrders) subParts.push(`${s.poRequestedOrders} PO req`);
  if (s.refundedOrders) subParts.push(`${s.refundedOrders} refunded`);
  if (!subParts.length) subParts.push('0 pending · 0 refunded');

  const actionParts = [
    `${s.unfulfilledPaid || 0} to ship`,
    `${s.processingOrders || 0} processing`,
    s.missingAddressOrders ? `${s.missingAddressOrders} missing addr` : s.rxAwaitingOrders ? `${s.rxAwaitingOrders} awaiting Rx` : `${s.shippedOrders || 0} shipped`,
  ];

  $('#kpis').innerHTML = `
    <div class="kpi"><small>Net revenue</small><strong>${usd(s.revenueCents)}</strong><span>${usd(s.taxCents)} tax · ${usd(s.shippingCents || 0)} shipping</span></div>
    <div class="kpi"><small>Paid orders</small><strong>${s.paidOrders}</strong><span>${esc(subParts.join(' · '))}</span></div>
    <div class="kpi ${actionCount > 0 ? 'is-action' : ''}"><small>Action needed</small><strong>${actionCount}</strong><span>${esc(actionParts.join(' · '))}</span></div>
    <div class="kpi"><small>Customers</small><strong>${s.customersCount}</strong><span>${s.accessOrders || 0} Access subs · ${s.webhookEventsCount} webhooks</span></div>
  `;

  const sku = s.bySku || {};
  const mixItems = [
    ['TH-01', sku.terminal || 0],
    ['Sight', sku.sight || 0],
    ['Cut lenses', sku['sight-lens'] || 0],
    ['Sound', sku.sound || 0],
    ['Mic', sku.mic || 0],
    ['RP1 / Pro', (sku.rp1 || 0) + (sku['rp1-pro'] || 0)],
    ['Access', sku.access || 0],
    ['Workstations', (sku.edge || 0) + (sku.studio || 0) + (sku.foundry || 0)],
  ];
  $('#product-mix').innerHTML = mixItems
    .map(([label, count]) => `<span class="mix-chip${count > 0 ? ' nonzero' : ''}">${esc(label)} <strong>${count}</strong></span>`)
    .join('');

  const qc = queueCounts();
  setBadge('badge-queue', qc.all, true);
  setBadge('badge-messages', state.messagesCounts?.awaitingSteadwell || state.overview?.summary?.awaitingSteadwellCount || 0, true);
  setBadge('badge-orders', state.orders.length, true);
  setBadge('badge-customers', state.customers.length, true);
  setBadge('badge-promos', state.promos.filter((p) => p.active).length, true);
}

function filteredOrders() {
  return state.orders.filter((o) => {
    if (tab === 'queue') {
      if (queueSegment === 'subscriptions') {
        if (!(o.status === 'paid' && o.meta?.hasAccess)) return false;
      } else {
        if (!isQueueOrder(o)) return false;
        if (queueSegment === 'shipping' && !(o.status === 'paid' && !o.meta?.isRobotics)) return false;
        if (queueSegment === 'missing_addr' && !(o.meta?.hasShippable !== false && !o.meta?.addressComplete)) return false;
        if (queueSegment === 'optical' && !o.meta?.hasSightLens) return false;
        if (queueSegment === 'robotics' && !(o.meta?.isRobotics || o.status === 'po_requested')) return false;
      }
    }
    if (tab === 'orders' && filters.status !== 'all' && o.status !== filters.status) return false;
    if (tab === 'orders' && filters.fulfillment !== 'all' && o.fulfillment_status !== filters.fulfillment) return false;
    if (filters.mode !== 'all' && o.stripe_mode !== filters.mode) return false;
    if (filters.q) {
      const q = filters.q.toLowerCase();
      const itemText = (o.items || []).map((i) => `${i.name} ${i.sku || ''} ${i.key || ''}`).join(' ');
      const hay = `${o.order_number} ${o.customer_email || ''} ${o.customer_name || ''} ${o.tracking_number || ''} ${o.meta?.heartbadgeHandle || ''} ${itemText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function formatAddress(addr, name) {
  if (!addr) return 'No shipping address collected';
  return [name, addr.line1, addr.line2, `${addr.city || ''}${addr.state ? ', ' + addr.state : ''} ${addr.postal_code || ''}`.trim(), addr.country].filter(Boolean).join('\n');
}

function renderSegments() {
  const el = $('#segments');
  if (tab === 'messages') {
    const mc = state.messagesCounts || { total: 0, awaitingSteadwell: 0, awaitingMember: 0, resolved: 0 };
    const defs = [
      ['all', 'All threads', mc.total],
      ['steadwell', 'Awaiting Steadwell', mc.awaitingSteadwell],
      ['member', 'Awaiting customer', mc.awaitingMember],
      ['resolved', 'Resolved', mc.resolved],
    ];
    el.hidden = false;
    el.innerHTML = defs.map(([id, label, count]) => `<button type="button" class="seg-btn${messageSegment === id ? ' active' : ''}" data-mseg="${id}">${esc(label)} <span>${count}</span></button>`).join('');
    return;
  }
  if (tab !== 'queue') { el.hidden = true; el.innerHTML = ''; return; }
  const qc = queueCounts();
  const defs = [
    ['all', 'All active', qc.all],
    ['shipping', 'Needs shipping', qc.shipping],
    ['missing_addr', 'Missing address', qc.missing_addr],
    ['optical', 'Optical Rx', qc.optical],
    ['robotics', 'Robotics / PO', qc.robotics],
    ['subscriptions', 'Subscriptions', qc.subscriptions],
  ];
  el.hidden = false;
  el.innerHTML = defs.map(([id, label, count]) => `<button type="button" class="seg-btn${queueSegment === id ? ' active' : ''}" data-seg="${id}">${esc(label)} <span>${count}</span></button>`).join('');
}

function renderMessagesInbox() {
  const q = filters.q.toLowerCase();
  const rows = (state.messagesInbox || []).filter((t) => {
    if (messageSegment === 'steadwell' && t.awaiting !== 'steadwell') return false;
    if (messageSegment === 'member' && t.awaiting !== 'member') return false;
    if (messageSegment === 'resolved' && t.loopStatus !== 'resolved') return false;
    if (q) {
      const hay = `${t.orderNumber} ${t.customerName} ${t.customerEmail || ''} ${t.topicLabel} ${t.lastPreview}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (!rows.length) {
    return `<div class="table-wrap empty-card"><strong>No ${messageSegment === 'all' ? '' : esc(messageSegment) + ' '}order threads yet</strong><span class="muted">Customer messages from My Orders and your outbound no-reply@steadwell.solutions updates stay organized here by topic and open-loop state.</span></div>`;
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Order</th><th>Customer</th><th>Topic &amp; Open Loop</th><th>Latest message</th><th>Msgs</th><th>Updated</th></tr></thead>
    <tbody>${rows.map((t) => {
      const loopCls = t.awaiting === 'steadwell' ? 'loop-pill-steadwell' : t.awaiting === 'member' ? 'loop-pill-member' : t.loopStatus === 'resolved' ? 'loop-pill-resolved' : '';
      return `<tr class="clickable" data-order-id="${esc(t.orderId)}" data-focus-thread="1">
        <td><strong class="mono">${esc(t.orderNumber)}</strong><div class="pill-row"><span class="pill ${esc(t.fulfillmentStatus)}">${esc(t.fulfillmentStatus)}</span></div></td>
        <td><strong>${esc(t.customerName)}</strong><br><span class="muted">${esc(t.customerEmail || '—')}</span></td>
        <td><div class="pill-row"><span class="pill">${esc(t.topicLabel)}</span><span class="pill ${loopCls}">${esc(t.loopLabel)}</span></div></td>
        <td style="max-width:340px"><span class="muted">${t.lastSenderRole === 'member' ? 'Customer' : 'Steadwell'}:</span> ${esc(t.lastPreview)}</td>
        <td><strong>${t.messageCount}</strong></td>
        <td class="muted">${fmtDate(t.lastMessageAt)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function renderOrdersTable(rows) {
  if (!rows.length) {
    const headline = tab === 'queue'
      ? (queueSegment === 'all' ? 'All caught up — no orders waiting right now.' : `No ${queueSegment} items in the queue.`)
      : 'No orders match these filters.';
    const sub = tab === 'queue'
      ? 'Paid hardware orders, Sight custom Rx jobs, and Robotics PO inquiries appear here automatically.'
      : 'Try clearing your search query or switching payment/fulfillment filters.';
    return `<div class="table-wrap empty-card">
      <strong>${esc(headline)}</strong>
      <span class="muted">${esc(sub)}</span>
      <div class="empty-actions">
        ${tab === 'queue' && state.orders.length > 0 ? '<button type="button" class="btn ghost" data-tab="orders">View all orders</button>' : ''}
        ${tab === 'queue' && queueSegment !== 'all' ? '<button type="button" class="btn ghost" data-seg="all">Show all active</button>' : ''}
        <button type="button" class="btn ghost" data-tab="emails">Preview emails</button>
        <button type="button" class="btn ghost" data-tab="readiness">Check readiness</button>
      </div>
    </div>`;
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Order</th><th>Customer</th><th>Ship to</th><th>Items</th><th>Total</th><th>Status</th><th>Created</th></tr></thead>
    <tbody>${rows.map((o) => {
      const m = o.meta || {};
      const addr = o.shippingAddress;
      const destLine = addr
        ? `${esc(o.shipping_name || o.customer_name || '')}<br><span class="muted">${esc([addr.city, addr.state, addr.postal_code].filter(Boolean).join(', '))}</span>`
        : '';
      const shipCell = m.hasShippable === false
        ? '<span class="muted">Digital</span>'
        : m.addressComplete
          ? `${destLine}<div class="pill-row"><span class="pill ok">Label ready</span></div>`
          : `<span class="pill test">Missing address</span>${m.missingAddressFields?.length ? `<br><span class="muted" style="font-size:.73rem">${esc(m.missingAddressFields.join(', '))}</span>` : ''}`;
      const badges = [
        `<span class="pill ${o.stripe_mode === 'live' ? 'paid' : 'test'}">${esc(o.stripe_mode)}</span>`,
        m.hasSightLens ? (m.rxMode === 'send_later' ? '<span class="pill test">Rx awaiting</span>' : '<span class="pill ok">Rx lens</span>') : '',
        m.isRobotics ? (o.status === 'po_requested' ? '<span class="pill po_requested">PO request</span>' : m.paymentPlan === 'deposit' ? '<span class="pill test">Deposit</span>' : '<span class="pill ok">Robotics</span>') : '',
        m.hasAccess ? `<span class="pill access">Access ${esc(m.accessPlan || '')}</span>` : '',
      ].filter(Boolean).join('');
      const hbLine = m.heartbadgeHandle ? `<br><span class="muted mono" style="font-size:.75rem">♥ ${esc(formatIdentity(m.heartbadgeHandle))}</span>` : '';
      return `<tr class="clickable" data-order-id="${esc(o.id)}">
        <td><strong class="mono">${esc(o.order_number)}</strong><div class="pill-row">${badges}</div></td>
        <td><strong>${esc(o.customer_name || o.shipping_name || 'Guest')}</strong><br><span class="muted">${esc(o.customer_email || '—')}</span>${hbLine}</td>
        <td>${shipCell}</td>
        <td>${(o.items || []).map((i) => `${esc(i.name)}${(i.quantity || 1) > 1 ? ` <strong>× ${i.quantity}</strong>` : ''}`).join('<br>')}</td>
        <td><strong>${usd(o.total_cents)}</strong>${m.balanceDueCents > 0 ? `<br><span class="muted">bal ${usd(m.balanceDueCents)}</span>` : `<br><span class="muted">tax ${usd(o.tax_cents)}</span>`}${o.promo_code ? `<br><span class="pill ok" style="margin-top:2px">${esc(o.promo_code)}</span>` : ''}</td>
        <td><div class="pill-row" style="margin-top:0"><span class="pill ${esc(o.status)}">${esc(o.status.replace('_', ' '))}</span><span class="pill ${esc(o.fulfillment_status)}">${esc(o.fulfillment_status)}</span></div>${o.tracking_number ? `<span class="mono muted" style="font-size:.75rem">${esc(o.tracking_number)}</span>` : ''}</td>
        <td class="muted">${fmtDate(o.created_at)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function renderCustomersTable() {
  const rows = state.customers.filter((c) => {
    if (!filters.q) return true;
    return `${c.email} ${c.name || ''} ${c.phone || ''} ${c.tags || ''} ${c.heartbadge_handle || ''}`.toLowerCase().includes(filters.q.toLowerCase());
  });
  if (!rows.length) {
    return `<div class="table-wrap empty-card"><strong>No customers yet</strong><span class="muted">Customers are created automatically when a Stripe checkout completes or a robotics PO inquiry is submitted.</span></div>`;
  }
  return `<div class="table-wrap"><table>
    <thead><tr><th>Customer</th><th>Phone</th><th>Orders</th><th>Lifetime spend</th><th>Tags</th><th>Last order</th></tr></thead>
    <tbody>${rows.map((c) => {
      const tags = String(c.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
      return `<tr class="clickable" data-customer-id="${esc(c.id)}">
        <td><strong>${esc(c.name || c.email)}</strong><br><span class="muted">${esc(c.email)}</span>${c.heartbadge_handle ? `<br><span class="muted mono" style="font-size:.75rem">♥ ${esc(formatIdentity(c.heartbadge_handle))}</span>` : ''}</td>
        <td class="muted">${esc(c.phone || '—')}</td>
        <td>${c.order_count || 0}</td>
        <td><strong>${usd(c.lifetime_spent_cents)}</strong></td>
        <td>${tags.length ? `<div class="pill-row">${tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>` : '<span class="muted">—</span>'}</td>
        <td class="muted">${fmtDate(c.last_order_at)}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function renderReadiness() {
  const r = state.overview?.readiness;
  const catalog = state.overview?.catalog || [];
  const webhooks = state.overview?.recentWebhooks || [];
  const hbH = state.hbHealth;
  const email = r?.email || {};
  const adminLabels = (r?.heartbadge?.adminUsers || ['tank']).map(formatIdentity);

  const trainingPkgs = state.overview?.training?.packages || [];

  return `<div class="grid-2">
    <div class="card">
      <h2>Payments, shipping &amp; email</h2>
      <div class="kv-list">
        <div class="kv-row"><span>Stripe API key</span><span class="pill ${r?.stripeSecretConfigured ? 'ok' : 'bad'}">${r?.stripeSecretConfigured ? `Configured (${esc(r.stripeMode)})` : 'Missing'}</span></div>
        <div class="kv-row"><span>Webhook signing secret</span><span class="pill ${r?.webhookSecretConfigured ? 'ok' : 'bad'}">${r?.webhookSecretConfigured ? 'Configured' : 'Missing'}</span></div>
        <div class="kv-row"><span>Email provider</span><span class="pill ${email.configured ? 'ok' : 'test'}">${email.configured ? (email.provider === 'cloudflare_email_sending' ? 'Cloudflare Email' : 'Resend API') : 'Preview only'}</span></div>
        <div class="kv-row"><span>From address</span><span class="mono muted">${esc(email.fromEmail || 'no-reply@steadwell.solutions')}</span></div>
        <div class="kv-row"><span>CoRA member API</span><span class="pill ok">steadwell.cora.shop_context.v1</span></div>
        <div class="kv-row"><span>Tax code</span><span class="mono">${esc(r?.taxCode || '—')}</span></div>
        <div class="kv-row"><span>Shipping countries</span><span class="mono">${esc((r?.allowedShippingCountries || []).join(', '))}</span></div>
        <div class="kv-row"><span>Shipping policy</span><span class="pill ok">${esc(r?.shipping?.label || '$49 flat US shipping on orders over $299')}</span></div>
        <div class="kv-row"><span>Webhook URL</span><span class="mono muted">${esc(r?.siteUrl || '')}/api/stripe/webhook</span></div>
      </div>
    </div>

    <div class="card">
      <h2>HeartBadge Connect &amp; admin access</h2>
      <div class="kv-list">
        <div class="kv-row"><span>Live status</span><span class="pill ${hbH?.ready ? 'ok' : 'test'}">${hbH ? (hbH.ready ? 'Ready' : 'Incomplete') : 'Checking'}</span></div>
        <div class="kv-row"><span>RP key accepted</span><span class="pill ${hbH?.checks?.heartcodeRpKey?.accepted ? 'ok' : 'bad'}">${hbH?.checks?.heartcodeRpKey?.accepted ? 'Verified' : hbH?.checks?.heartcodeRpKey?.configured ? 'Rejected' : 'Missing'}</span></div>
        <div class="kv-row"><span>Session secret</span><span class="pill ${r?.heartbadge?.sessionSecretConfigured ? 'ok' : 'bad'}">${r?.heartbadge?.sessionSecretConfigured ? 'Configured' : 'Missing'}</span></div>
        <div class="kv-row"><span>QR Pair / Passkeys</span><span class="pill ${hbH?.lanes?.passkey ? 'ok' : 'test'}">${hbH?.lanes?.passkey ? 'Enabled' : 'Pending'}</span></div>
        <div class="kv-row"><span>Proof of Pulse OIDC</span><span class="pill">${r?.heartbadge?.oidcEnabled ? 'Enabled' : 'Optional (off)'}</span></div>
        <div class="kv-row"><span>Relying party ID</span><span class="mono">${esc(r?.heartbadge?.rpId || 'steadwell-shop')}</span></div>
        <div class="kv-row"><span>Admin allowlist</span><span class="mono muted">${esc(adminLabels.join(', '))}</span></div>
        <div class="kv-row"><span>Break-glass token</span><span class="pill">${r?.adminTokenConfigured ? 'Configured' : 'Unset'}</span></div>
      </div>
    </div>
  </div>

  <div class="grid-2" style="margin-top:16px">
    <div class="card">
      <h2>Active catalog (D1 · ${catalog.length})</h2>
      <div style="overflow:auto">
        <table><thead><tr><th>Item</th><th>Price</th><th>Stripe Price</th><th>Status</th></tr></thead>
        <tbody>${catalog.map((c) => {
          const suffix = c.item_key === 'access-monthly' ? '/mo' : c.item_key === 'access-yearly' ? '/yr' : '';
          return `<tr>
            <td><strong>${esc(c.name)}</strong><br><span class="mono muted">${esc(c.sku || c.item_key)}</span></td>
            <td style="white-space:nowrap">${c.unit_amount_cents ? `${usd(c.unit_amount_cents)}${suffix}` : 'Pending'}</td>
            <td class="mono muted">${esc(c.stripe_price_id || (c.item_key.startsWith('access-') || c.item_key.startsWith('rp1') ? 'Dynamic' : '—'))}</td>
            <td><span class="pill ${c.active ? 'ok' : ''}">${c.active ? 'Live' : 'Hidden'}</span></td>
          </tr>`;
        }).join('')}</tbody></table>
      </div>
    </div>

    <div class="card">
      <h2>Steadwell Academy training seats (${trainingPkgs.length})</h2>
      ${trainingPkgs.length ? `<div style="overflow:auto">
        <table><thead><tr><th>Package</th><th>Price</th><th>Claimed</th><th>Remaining</th><th>Status</th></tr></thead>
        <tbody>${trainingPkgs.map((p) => `<tr>
          <td><strong>${esc(p.name)}</strong></td>
          <td style="white-space:nowrap">${usd(p.priceCents || 0)}</td>
          <td>${typeof p.seatsClaimed === 'number' ? `${p.seatsClaimed} / ${p.seatsTotal}` : '—'}</td>
          <td>${typeof p.seatsRemaining === 'number' ? p.seatsRemaining : '—'}</td>
          <td><span class="pill ${p.soldOut ? 'bad' : 'ok'}">${p.soldOut ? 'Sold out' : 'Open'}</span></td>
        </tr>`).join('')}</tbody></table>
        <p class="muted" style="margin:8px 0 0;font-size:.8rem">Seats are stored in D1 (<span class="mono">training_packages.seats_total</span>) and claimed first come, first served at checkout. Completed trainings keep their seat and earn the Steadwell Heart Badge.</p>
      </div>` : '<p class="muted" style="margin:0">Run migration <span class="mono">0015_training_packages.sql</span> to enable Steadwell Academy training seats.</p>'}
    </div>

    <div class="card">
      <h2>Recent Stripe webhooks (${webhooks.length})</h2>
      ${webhooks.length ? `<div style="overflow:auto"><table><thead><tr><th>Event</th><th>Mode</th><th>Processed</th></tr></thead>
      <tbody>${webhooks.map((w) => `<tr>
        <td><span class="mono">${esc(w.event_type)}</span><br><span class="mono muted" style="font-size:.74rem">${esc(w.id)}</span></td>
        <td><span class="pill ${w.stripe_mode === 'live' ? 'paid' : 'test'}">${esc(w.stripe_mode)}</span></td>
        <td class="muted">${fmtDate(w.processed_at)}</td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">No webhook events recorded yet. Completed Stripe checkouts and subscriptions will appear here.</p>'}
    </div>
  </div>`;
}

function renderPromos() {
  const productOpts = [
    ['terminal', 'CoRA TH-01 ($499)'],
    ['sight', 'Steadwell Sight: Halo Edition ($499)'],
    ['sound', 'Steadwell Sound Pocket ($249)'],
    ['mic', 'Steadwell Bluetooth Mic ($35)'],
    ['edge', 'VITA Edge ($2,499)'],
    ['studio', 'VITA Studio ($4,199)'],
    ['foundry', 'Foundry GX1 ($4,299)'],
    ['pocket', 'Steadwell Pocket ($499)'],
    ['creator', 'Creator Pack ($299)'],
    ['rp1', 'Roboto 01 · RP1 ($45,000)'],
    ['rp1-pro', 'Roboto 01 · RP1 Pro ($55,000)'],
  ];
  const isLive = state.overview?.readiness?.stripeMode === 'live';
  return `<div class="grid-2">
    <div class="card">
      <h2>Coupon codes (${state.promos.length})</h2>
      ${state.promos.length ? `<div style="overflow:auto"><table><thead><tr><th>Code</th><th>Product</th><th>Discount</th><th>Used</th><th>Status</th><th></th></tr></thead>
      <tbody>${state.promos.map((p) => `<tr>
        <td><strong class="mono">${esc(p.code)}</strong><br><span class="muted">${esc(p.label || '')}</span></td>
        <td class="mono">${esc(p.item_key)}</td>
        <td>${p.discount_type === 'percent_off' ? `${p.percent_off}% off` : `−${usd(p.amount_off_cents)}${p.target_price_cents != null ? `<br><span class="muted">→ ${usd(p.target_price_cents)}</span>` : ''}`}</td>
        <td>${p.times_redeemed || 0}${p.max_redemptions ? ` / ${p.max_redemptions}` : ''}</td>
        <td><span class="pill ${p.active ? 'ok' : ''}">${p.active ? 'Active' : 'Paused'}</span></td>
        <td><button type="button" class="btn ghost sm" data-toggle-promo="${esc(p.code)}" data-next-active="${p.active ? '0' : '1'}">${p.active ? 'Pause' : 'Enable'}</button></td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">No coupon codes created yet.</p>'}
    </div>
    <form id="new-promo-form" class="card form-grid">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <h2 style="margin:0">Create product coupon</h2>
        <span class="pill ${isLive ? 'ok' : 'test'}">${isLive ? 'Syncs to Stripe live' : 'D1 only'}</span>
      </div>
      <p class="muted" style="margin:0">Creates a product-scoped promotion code${isLive ? ' in Stripe (live mode) and saves it to D1 immediately.' : ' in D1.'}</p>
      <div class="form-row">
        <label>Code<input name="code" required placeholder="FOUNDER37" style="text-transform:uppercase"></label>
        <label>Product<select name="itemKey">${productOpts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      </div>
      <label>Discount type
        <select name="discountType" id="promo-type-select">
          <option value="fixed_amount" ${promoDiscountType === 'fixed_amount' ? 'selected' : ''}>Fixed USD amount / target price</option>
          <option value="percent_off" ${promoDiscountType === 'percent_off' ? 'selected' : ''}>Percentage off (%)</option>
        </select>
      </label>
      <div id="promo-pct-wrap" ${promoDiscountType === 'percent_off' ? '' : 'hidden'}>
        <label>Percent off (1–100)<input name="percentOff" type="number" step="0.01" min="1" max="100" ${promoDiscountType === 'percent_off' ? 'required' : ''} placeholder="15"></label>
      </div>
      <div id="promo-fixed-wrap" class="form-row" ${promoDiscountType === 'percent_off' ? 'hidden' : ''}>
        <label>Target price (USD)<input name="targetPriceDollars" type="number" step="0.01" min="0" placeholder="299"></label>
        <label>Or amount off (USD)<input name="amountOffDollars" type="number" step="0.01" min="0.01" placeholder="200"></label>
      </div>
      <div class="form-row">
        <label>Max redemptions (optional)<input name="maxRedemptions" type="number" min="1" placeholder="Unlimited"></label>
        <label>Label<input name="label" placeholder="Founder cost pricing"></label>
      </div>
      <button type="submit" class="btn primary wide">${isLive ? 'Create & sync to Stripe' : 'Create coupon code'}</button>
    </form>
  </div>`;
}

function renderEmailsTab() {
  const templates = state.emails?.templates || [];
  const provider = state.emails?.provider || { configured: false, provider: 'none', fromEmail: 'no-reply@steadwell.solutions' };
  if (!templates.length) {
    return '<div class="card empty-card"><strong>Email templates unavailable</strong><span class="muted">Could not reach /api/admin/emails on this host.</span></div>';
  }
  const active = templates.find((t) => t.id === selectedEmailId) || templates[0];
  selectedEmailId = active.id;
  const provLabel = provider.configured
    ? (provider.provider === 'cloudflare_email_sending' ? 'Cloudflare Email Sending' : 'Resend API')
    : 'Preview mode (bind env.EMAIL or RESEND_API_KEY)';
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
          <button type="button" class="btn sm ${emailViewMode === 'html' ? 'primary' : 'ghost'}" data-email-view="html">HTML</button>
          <button type="button" class="btn sm ${emailViewMode === 'text' ? 'primary' : 'ghost'}" data-email-view="text">Plain text</button>
          <button type="button" class="btn sm ghost" data-email-copy="html">Copy HTML</button>
          <button type="button" class="btn sm ghost" data-email-copy="text">Copy text</button>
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

const ambassadorLabels = {
  awaiting_payment: 'Awaiting payment',
  payment_verification: 'Verify invoice',
  ready_to_credit: 'Ready to credit',
  pending_review: 'Ready to credit',
  approved: 'Approved · ready',
  credited: 'Credited to Draw',
  paid: 'Settled (external)',
  ineligible: 'Ineligible',
  needs_clawback: 'Refunded · clawback',
  settlement_review: 'Needs adjustment',
  reversed: 'Reversed',
};
function renderAmbassadors() {
  const data = state.ambassadors;
  if (!data) return '<div class="card empty-card"><strong>Ambassadors unavailable</strong><span class="muted">Apply migrations 0009–0011 and refresh.</span></div>';
  const p = data.policy || {};
  const t = data.totals || {};
  return `<div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:14px">
      <div class="kpi"><span>Ready to credit</span><strong>${usd(t.readyCents ?? t.approvedCents ?? 0)}</strong><small>Paid &amp; eligible for Draw</small></div>
      <div class="kpi"><span>Credited to Draw</span><strong>${usd(t.creditedCents ?? t.paidCents ?? 0)}</strong><small>In HeartBadge balances</small></div>
      <div class="kpi"><span>Awaiting payment</span><strong>${usd(t.pendingCents ?? 0)}</strong><small>Pending / invoice check</small></div>
      <div class="kpi"><span>Clawback review</span><strong>${usd(t.clawbackCents ?? 0)}</strong><small>Refunded or disputed</small></div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <h2 style="margin:0 0 6px">Steadwell Ambassadors &amp; HeartBadge Draw</h2>
          <p style="margin:0 0 6px"><span class="pill ${p.enabled ? 'ok' : 'test'}">${p.enabled ? `Live · ${esc(p.scheduleVersion || 'commissions-2026-12-v1')}` : 'Enrollment paused'}</span> <span class="muted"><strong>25%</strong> Retail &amp; Access (first 12 mos through Dec 31 ET) · <strong>20%</strong> Workshop/Studio (VITA Edge, Studio, Foundry GX1) · <strong>10%</strong> Robotics (RP1 &amp; RP1 Pro deposits/turnkey). <strong>Excluded (0%):</strong> Steadwell Sight, Sight lenses, promo-discounted orders, self-referrals, tax &amp; shipping.</span></p>
        </div>
      </div>
      <form id="assign-referrer-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
        <label style="flex:1;min-width:180px">Order # or ID
          <input name="orderId" required placeholder="SW-2026-FRANK01" class="mono">
        </label>
        <label style="flex:1.4;min-width:220px">Referrer (HeartBadge profile name or code)
          <input name="referrer" placeholder="tank, FREE, or HBL47WVK5Q (blank to clear)">
        </label>
        <button type="submit" class="btn primary">Assign referrer</button>
      </form>
    </div>
    ${data.sales.length ? `<div class="table-wrap"><table><thead><tr><th>Order</th><th>Ambassador</th><th>Source</th><th>Eligible</th><th>Commission</th><th>Status</th><th>HeartBadge Draw / Review</th></tr></thead><tbody>${data.sales.map((s) => `<tr>
      <td><button type="button" class="btn ghost sm" data-order-id="${esc(s.orderId)}">${esc(s.orderNumber)}</button>${s.kind === 'access_renewal' ? `<small class="muted" style="display:block">Access renewal · ${esc(new Date(s.periodStart).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }))}</small>` : ''}</td>
      <td>${esc(formatIdentity(s.handle || s.memberRef))}${s.hbReferralCode ? `<small class="muted mono" style="display:block">${esc(s.hbReferralCode)}</small>` : ''}</td>
      <td><span class="pill">${esc(s.attributionSource || 'url')}</span></td>
      <td>${usd(s.eligibleCents)}</td>
      <td><strong>${usd(s.commissionCents)}</strong>${s.lines?.length ? s.lines.map((l) => `<small class="muted" style="display:block">${esc(l.name)} · ${l.rateBps / 100}% · ${usd(l.commissionCents)}</small>`).join('') : ` · ${s.rateBps / 100}%`}${s.commissionScheduleVersion ? `<small class="muted mono" style="display:block">${esc(s.commissionScheduleVersion)}</small>` : ''}</td>
      <td><span class="pill ${s.status === 'credited' || s.status === 'paid' ? 'ok' : s.status === 'needs_clawback' || s.status === 'ineligible' ? 'danger' : s.status === 'ready_to_credit' || s.status === 'approved' ? 'pending' : ''}">${esc(ambassadorLabels[s.status] || s.status)}</span>${s.hbLotId ? `<small class="muted mono" style="display:block">lot ${esc(String(s.hbLotId).slice(0, 8))}</small>` : s.settlementRef ? `<small class="muted mono" style="display:block">${esc(s.settlementRef)}</small>` : ''}${s.hbDebtCents ? `<small style="display:block;color:#a02424">debt ${usd(s.hbDebtCents)}</small>` : ''}</td>
      <td style="white-space:nowrap">
        ${s.status === 'payment_verification' ? `<button class="btn sm primary" data-ambassador-action="verify_payment" data-sale-id="${esc(s.entryId)}" data-sale-kind="${esc(s.kind)}">Verify payment</button>` : ''}
        ${['ready_to_credit', 'approved'].includes(s.status) ? `<button class="btn sm primary" data-ambassador-action="credit_heartbadge" data-sale-id="${esc(s.entryId)}" data-sale-kind="${esc(s.kind)}">Credit to Draw</button> <button class="btn sm ghost" data-ambassador-action="record_paid" data-sale-id="${esc(s.entryId)}" data-sale-kind="${esc(s.kind)}">Log external</button>` : ''}
        ${['needs_clawback', 'credited'].includes(s.status) ? `<button class="btn sm danger" data-ambassador-action="reverse_heartbadge" data-sale-id="${esc(s.entryId)}" data-sale-kind="${esc(s.kind)}">Reverse in HB</button>` : ''}
        ${['pending', 'approved'].includes(s.reviewState) ? ` <button class="btn sm ghost" data-ambassador-action="reject" data-sale-id="${esc(s.entryId)}" data-sale-kind="${esc(s.kind)}">Reject</button>` : ''}
      </td>
    </tr>`).join('')}</tbody></table></div>` : '<div class="card empty-card"><strong>No referred orders yet</strong><span class="muted">Use the form above to backfill a referrer on any order, or share a HeartBadge profile name at checkout.</span></div>'}`;
}
function renderControls() {
  if (tab === 'readiness' || tab === 'promos' || tab === 'emails' || tab === 'ambassadors') { $('#controls').innerHTML = ''; return; }
  if (tab === 'messages') {
    $('#controls').innerHTML = `<input id="q-input" value="${esc(filters.q)}" placeholder="Search threads by order #, customer, topic, or preview">`;
    return;
  }
  if (tab === 'customers') {
    $('#controls').innerHTML = `<input id="q-input" value="${esc(filters.q)}" placeholder="Search customers by name, email, phone, tag, or HeartBadge">`;
    return;
  }
  $('#controls').innerHTML = `
    <input id="q-input" value="${esc(filters.q)}" placeholder="Search order #, email, name, product, HeartBadge, or tracking #">
    <select id="mode-filter">
      <option value="all" ${filters.mode === 'all' ? 'selected' : ''}>All modes</option>
      <option value="live" ${filters.mode === 'live' ? 'selected' : ''}>Live only</option>
      <option value="test" ${filters.mode === 'test' ? 'selected' : ''}>Test only</option>
    </select>
    ${tab === 'orders' ? `
      <select id="status-filter">
        ${['all', 'paid', 'po_requested', 'pending', 'payment_failed', 'expired', 'refunded'].map((s) => `<option value="${s}" ${filters.status === s ? 'selected' : ''}>Payment: ${s.replace('_', ' ')}</option>`).join('')}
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
  renderSegments();
  renderControls();
  if (tab === 'queue' || tab === 'orders') $('#content').innerHTML = renderOrdersTable(filteredOrders());
  else if (tab === 'messages') $('#content').innerHTML = renderMessagesInbox();
  else if (tab === 'customers') $('#content').innerHTML = renderCustomersTable();
  else if (tab === 'promos') $('#content').innerHTML = renderPromos();
  else if (tab === 'ambassadors') $('#content').innerHTML = renderAmbassadors();
  else if (tab === 'emails') $('#content').innerHTML = renderEmailsTab();
  else $('#content').innerHTML = renderReadiness();
}

function renderRoboticsSheet(order) {
  const b = order.build;
  if (b?.kind !== 'robotics' || !b.robot) return '';
  const r = b.robot;
  const planLabel = order.status === 'po_requested' ? 'Formal PO / Wire Quote Request' : b.paymentPlan === 'deposit' ? 'Build Slot Deposit ($2,500/unit)' : 'Turnkey Full Build';
  return `<div class="drawer-section robotics">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div>
        <strong>Robotics Build Spec · ${esc(r.id?.toUpperCase() || 'RP1')}</strong>
        <div class="muted" style="font-size:.82rem">${esc(planLabel)}</div>
      </div>
      <button type="button" class="btn ghost sm" id="copy-robot-json">Copy Build JSON</button>
    </div>
    <div class="pill-row">
      <span class="pill">${esc(r.paint || '—')} / ${esc(r.trim || '—')}</span>
      <span class="pill">Head: ${esc(r.head || '—')}</span>
      <span class="pill">Hands: ${esc(r.hands || '—')}</span>
      ${r.callsign ? `<span class="pill ok">“${esc(r.callsign)}”</span>` : ''}
      ${r.qty > 1 ? `<span class="pill ok">Qty: ${esc(r.qty)}</span>` : ''}
    </div>
    <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:.86rem">
      <span><strong>Configured total:</strong> ${usd(b.configuredTotalCents || order.total_cents)}</span>
      ${b.depositTotalCents ? `<span><strong>Deposit:</strong> ${usd(b.depositTotalCents)}</span>` : ''}
      ${b.balanceDueCents > 0 ? `<span><strong>Balance due:</strong> ${usd(b.balanceDueCents)}</span>` : ''}
      ${b.tierPercent ? `<span><strong>Fleet tier:</strong> −${b.tierPercent}%</span>` : ''}
    </div>
  </div>`;
}

function renderTrainingSheet(order) {
  const tp = order.build?.trainingPackage || null;
  const enr = order.training || null;
  if (!tp && !enr) return '';
  const name = enr?.packageName || tp?.name || tp?.packageName || 'Training';
  const price = enr?.priceCents ?? tp?.priceCents ?? 0;
  const status = enr?.status || 'held';
  const badge = enr?.credentialId
    ? `<div class="pill-row"><span class="pill ok">♥ Steadwell Heart Badge</span><span class="mono">${esc(enr.credentialId)}</span></div>
       ${enr.badgeHash ? `<div class="mono muted" style="font-size:.74rem;word-break:break-all">${esc(enr.badgeHash)}</div>` : ''}`
    : '';
  return `<div class="drawer-section training">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div>
        <strong>Steadwell Academy training · ${esc(name)}</strong>
        <div class="muted" style="font-size:.82rem">${usd(price)} · Limited seat · First come, first served</div>
      </div>
      <span class="pill ${status === 'completed' ? 'ok' : ['held', 'enrolled'].includes(status) ? 'test' : 'bad'}">${esc(status)}</span>
    </div>
    ${enr?.handle ? `<div class="muted" style="font-size:.82rem">HeartBadge member: <strong>${esc(formatIdentity(enr.handle))}</strong></div>` : ''}
    ${enr?.completedAt ? `<div class="muted" style="font-size:.82rem">Completed ${fmtDate(enr.completedAt)} by ${esc(enr.completedBy || 'admin')}</div>` : ''}
    ${badge}
    ${status === 'enrolled' ? `<button type="button" class="btn primary sm" style="width:fit-content" id="training-complete-btn">Mark training complete &amp; issue Steadwell Heart Badge</button>` : ''}
    ${status === 'held' ? '<div class="muted" style="font-size:.82rem">Seat is held until payment settles. Completion unlocks once enrolled.</div>' : ''}
  </div>`;
}

function renderOpticalLensSheet(order) {
  const lens = order.build?.sightLens;
  const agent = order.build?.opticalAgentOrder;
  if (!lens && !agent) return '';
  const rxMode = lens?.rxMode || agent?.rxMode || 'none';
  const pkgName = agent?.lensPackage ? `${agent.lensPackage.name} (${agent.lensPackage.index})` : (lens?.packageId || '—');
  const addonTxt = agent?.addon?.label || lens?.addonId || 'Clear';
  const rxBody = (() => {
    if (rxMode === 'none') return '<p class="muted" style="margin:4px 0 0">Non-Prescription (0.00 plano optical cut lenses)</p>';
    if (rxMode === 'readers') return `<p style="margin:4px 0 0"><strong>Ready Readers:</strong> ${esc(lens?.readerPower || agent?.readerPower || '—')} (equal power both eyes)</p>`;
    if (rxMode === 'send_later') return '<p style="margin:4px 0 0"><span class="pill test">Awaiting Rx</span> Customer selected “Send later” — follow up before ordering lenses.</p>';
    if (rxMode === 'upload') {
      const f = lens?.rxFile;
      const safeUrl = safeDataUrl(f?.dataUrl);
      const isImg = safeUrl && /^data:image\//i.test(safeUrl);
      return `<div style="margin-top:6px;display:grid;gap:6px">
        <div><strong>Uploaded Rx file:</strong> ${esc(f?.name || agent?.rxFile?.name || 'Attached')}</div>
        ${isImg ? `<img src="${esc(safeUrl)}" alt="Customer prescription" style="max-width:260px;max-height:180px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff">` : ''}
        ${safeUrl ? `<a class="btn ghost sm" style="width:fit-content" href="${esc(safeUrl)}" download="${esc(f?.name || 'prescription')}">Download Rx file</a>` : ''}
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
    return `<div style="margin-top:6px;display:grid;gap:8px">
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

  return `<div class="drawer-section optical">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div>
        <strong>Optical Fulfillment · Brilliant Labs Cut Lens Halo</strong>
        <div class="muted" style="font-size:.82rem">Partner: smartbuyglasses.com · Single-package bundle</div>
      </div>
      <button type="button" class="btn ghost sm" id="copy-lens-json">Copy Agent JSON</button>
    </div>
    <div class="pill-row">
      <span class="pill ok">${esc(agent?.usageLabel || lens?.usage || 'Custom')}</span>
      <span class="pill">${esc(pkgName)}</span>
      <span class="pill">${esc(addonTxt)}</span>
      ${lens?.arCoating ? '<span class="pill">AR + Scratch (+$10)</span>' : ''}
      ${lens?.prism ? '<span class="pill">Prism (+$19)</span>' : ''}
    </div>
    ${rxBody}
    ${lens?.notes ? `<p class="muted" style="margin:4px 0 0;font-size:.84rem"><strong>Customer notes:</strong> ${esc(lens.notes)}</p>` : ''}
  </div>`;
}

async function openOrder(id, { focusThread = false } = {}) {
  const data = await api(`/api/admin/orders/${encodeURIComponent(id)}`);
  const { order, events, messages = [], openLoop = null, ambassadorSale = null } = data;
  const addr = order.shippingAddress || {};
  const addrText = formatAddress(order.shippingAddress, order.shipping_name || order.customer_name);
  const opticalSheetHtml = renderOpticalLensSheet(order);
  const roboticsSheetHtml = renderRoboticsSheet(order);
  const trainingSheetHtml = renderTrainingSheet(order);
  const accessSub = order.build?.accessSubscription;
  const accessSheetHtml = accessSub
    ? `<div class="drawer-section access">
        <strong>Steadwell Access · Private Cloud Subscription</strong>
        <div class="muted">${esc(accessSub.label)} · Billed ${esc(accessSub.interval)}ly via Stripe</div>
      </div>`
    : '';
  const stripeLink = stripeDashLink(order);
  const trackLink = safeHttpUrl(order.tracking_url);
  const hbHandle = order.heartbadge_handle || order.build?.heartbadge?.handle || '';
  const emailConfigured = Boolean(state.overview?.readiness?.email?.configured);
  const fromEmail = state.overview?.readiness?.email?.fromEmail || 'no-reply@steadwell.solutions';
  const loopPill = openLoop?.hasOpenLoop
    ? `<span class="pill ${openLoop.awaiting === 'steadwell' ? 'loop-pill-steadwell' : 'loop-pill-member'}">${openLoop.awaiting === 'steadwell' ? 'Awaiting Steadwell' : 'Awaiting customer'}</span>`
    : (openLoop?.status === 'resolved' ? '<span class="pill loop-pill-resolved">Resolved</span>' : '');
  const quickReplies = [
    ['Confirm address', 'shipping', 'open_they_owe', 'Please confirm your shipping address', 'Hi — before we dispatch your order, please confirm the shipping address below is accurate (apt/suite # and phone for delivery). Reply right in your My Orders thread!'],
    ['Request Rx upload', 'optical_rx', 'open_they_owe', 'Prescription needed for your Sight lenses', 'Hi — your Steadwell Sight frame is reserved. Please attach your eye prescription (JPG, PNG, or PDF) in My Orders so we can order and fit your custom cut Halo lenses in one box.'],
    ['Tracking update', 'shipping', 'resolved', 'Your shipment is on the move', 'Good news — your order is packed and moving with the carrier. Tracking details are attached below and synced to your HeartBadge order portal.'],
    ['PO quote update', 'robotics', 'open_they_owe', 'Roboto 01 quotation & scheduling', 'Hi — we reviewed your Roboto 01 build configuration and are ready to finalize your formal quotation, freight schedule, and deposit/wire terms. Reply here with any lab requirements.'],
    ['Resolved', 'general', 'resolved', 'Order update resolved', 'Everything on this request is complete on our end. Reply in My Orders anytime if you need anything else!'],
  ];
  const threadHtml = `<section class="thread-wrap" id="order-thread-section">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div>
        <strong>Order thread &amp; Trellis log (${messages.length})</strong>
        <div class="muted" style="font-size:.78rem">Outbound emails send from <span class="mono">${esc(fromEmail)}</span> · Shared messages sync to member HeartBadge &amp; CoRA context</div>
      </div>
      ${loopPill}
    </div>
    <div class="thread-list">
      ${messages.length ? messages.map((m) => {
        const cls = m.visibility === 'internal' ? 'is-internal' : m.senderRole === 'member' ? 'is-member' : 'is-admin';
        const shortHash = m.contentHash ? m.contentHash.replace('sha256:', '').slice(0, 10) : '';
        return `<article class="msg-bubble ${cls}">
          <div class="msg-head">
            <span><strong>${esc(m.visibility === 'internal' ? 'Internal note' : m.senderRole === 'member' ? `Member · ${formatIdentity(m.senderLabel)}` : 'Steadwell Support')}</strong> · ${esc(m.topicLabel)}</span>
            <span>${fmtDate(m.createdAt)}</span>
          </div>
          ${m.subject ? `<div style="font-size:.83rem;font-weight:700">${esc(m.subject)}</div>` : ''}
          <p class="msg-body">${esc(m.body)}</p>
          <div class="msg-foot">
            <span>${m.visibility === 'internal' ? 'Hidden from member & CoRA' : m.emailSent ? `Emailed via ${esc(m.emailProvider || 'email')}` : 'Queued — not emailed yet'} · ${esc(m.loopLabel)}</span>
            <span style="display:inline-flex;align-items:center;gap:8px">
              ${m.visibility === 'shared' && m.senderRole === 'admin' && !m.emailSent && order.customer_email ? `<button type="button" class="btn primary sm" data-send-queued="${esc(m.id)}">Send email now</button>` : ''}
              ${shortHash ? `<span class="mono">sha256:${esc(shortHash)}</span>` : ''}
            </span>
          </div>
        </article>`;
      }).join('') : '<p class="muted" style="margin:0">No messages yet. Start a thread below to email the customer or log an internal note.</p>'}
    </div>
    <form id="admin-msg-form" class="form-grid" style="background:#f8faf8;border:1px solid #dfe5dd;border-radius:12px;padding:13px">
      <div class="chip-row">
        <span class="muted" style="font-size:.76rem;align-self:center">Templates:</span>
        ${quickReplies.map(([lbl], idx) => `<button type="button" class="chip-btn" data-qr-idx="${idx}">${esc(lbl)}</button>`).join('')}
      </div>
      <div class="form-row">
        <label>Delivery / visibility
          <select name="visibility" id="m-vis">
            <option value="shared_email">Shared + Email (${esc(fromEmail)})</option>
            <option value="shared">Shared in My Orders only</option>
            <option value="internal">Internal note (hidden from member &amp; CoRA)</option>
          </select>
        </label>
        <label>Topic (Trellis matter)
          <select name="topic" id="m-topic">
            <option value="shipping">Shipping &amp; address</option>
            <option value="optical_rx">Optical Rx &amp; lenses</option>
            <option value="robotics">Robotics build / PO</option>
            <option value="billing">Billing &amp; receipt</option>
            <option value="access">Steadwell Access</option>
            <option value="general">General</option>
          </select>
        </label>
      </div>
      <div class="form-row">
        <label>Subject (optional)
          <input name="subject" id="m-subject" placeholder="Short summary shown in email &amp; thread">
        </label>
        <label>Open-loop state
          <select name="loopStatus" id="m-loop">
            <option value="open_they_owe">Awaiting customer reply</option>
            <option value="resolved">Resolved</option>
            <option value="none">Log only</option>
          </select>
        </label>
      </div>
      <label>Message
        <textarea name="body" id="m-body" rows="3" required maxlength="2000" placeholder="Write an update regarding shipping, Rx verification, or their order…"></textarea>
      </label>
      <label class="check-row" id="m-inc-ship-row"><input type="checkbox" name="includeShipping" id="m-inc-ship" checked>Include current shipping address &amp; tracking block in email</label>
      <button type="submit" class="btn dark wide" id="m-send-btn">${emailConfigured ? `Send email from ${esc(fromEmail)}` : 'Post message (email preview mode)'}</button>
    </form>
  </section>`;

  $('#drawer-body').innerHTML = `<div class="drawer-inner">
    <div class="drawer-head">
      <div>
        <h2 id="drawer-title" class="mono">${esc(order.order_number)}</h2>
        <div class="pill-row">
          <span class="pill ${esc(order.status)}">${esc(order.status.replace('_', ' '))}</span>
          <span class="pill ${esc(order.fulfillment_status)}">${esc(order.fulfillment_status)}</span>
          <span class="pill ${order.stripe_mode === 'live' ? 'paid' : 'test'}">${esc(order.stripe_mode)}</span>
          ${hbHandle ? `<span class="pill ok">♥ ${esc(formatIdentity(hbHandle))}</span>` : ''}
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        ${stripeLink ? `<a class="btn ghost sm" href="${esc(stripeLink)}" target="_blank" rel="noopener">Stripe ↗</a>` : ''}
        <button type="button" class="btn ghost sm" id="close-drawer">Close</button>
      </div>
    </div>

    <div class="grid-2">
      <div style="display:grid;gap:8px;align-content:start">
        <strong>Customer</strong>
        <p class="muted" style="margin:0">${esc(order.customer_name || 'Guest')}<br>${order.customer_email ? `<a href="mailto:${esc(order.customer_email)}" style="color:var(--green)">${esc(order.customer_email)}</a>` : '—'}<br>${esc(order.customer_phone || 'No phone')}</p>
        ${order.customer_id ? `<button type="button" class="btn ghost sm" style="width:fit-content" id="jump-customer">Open customer CRM →</button>` : ''}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px">
          <strong>Shipping address</strong>
          <span class="pill ${order.shippingCheck?.complete ? 'ok' : 'test'}">${order.shippingCheck?.complete ? 'Label ready' : 'Missing details'}</span>
        </div>
        <div class="addr" id="ship-addr">${esc(addrText)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn ghost sm" id="copy-addr">Copy address</button>
          <button type="button" class="btn ghost sm" id="copy-label-json">Copy Label JSON</button>
        </div>
      </div>
      <div style="display:grid;gap:8px;align-content:start">
        <strong>Order items</strong>
        <div style="display:grid;gap:8px">${(order.items || []).map((i) => {
          const qty = i.quantity || 1;
          const orig = (i.unitAmountCents || 0) * qty;
          const fin = (i.finalUnitAmountCents ?? i.unitAmountCents ?? 0) * qty;
          const discounted = fin < orig;
          return `<div style="display:flex;justify-content:space-between;gap:12px"><span>${esc(i.name)} × ${qty}</span><strong style="white-space:nowrap">${discounted ? `<span class="strike">${usd(orig)}</span>` : ''}${usd(fin)}</strong></div>`;
        }).join('')}</div>
        <hr style="border:0;border-top:1px solid var(--line);margin:4px 0">
        <div style="display:grid;gap:4px;font-size:.9rem">
          <div style="display:flex;justify-content:space-between"><span>Subtotal</span><span>${usd(order.subtotal_cents)}</span></div>
          ${order.discount_cents ? `<div style="display:flex;justify-content:space-between;color:var(--green)"><span>Discount${order.promo_code ? ` (${esc(order.promo_code)})` : ''}</span><strong>−${usd(order.discount_cents)}</strong></div>` : ''}
          <div style="display:flex;justify-content:space-between"><span>Shipping</span><span>${order.shipping_cents ? usd(order.shipping_cents) : 'Free'}</span></div>
          <div style="display:flex;justify-content:space-between"><span>Tax</span><span>${usd(order.tax_cents)}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:1rem"><strong>Total</strong><strong>${usd(order.total_cents)}</strong></div>
        </div>
        ${order.purpose || order.purpose_note ? `<p class="muted" style="margin:6px 0 0"><strong>Purpose:</strong> ${esc([order.purpose, order.purpose_note].filter(Boolean).join(' · '))}</p>` : ''}
      </div>
    </div>

    ${accessSheetHtml}
    ${roboticsSheetHtml}
    ${opticalSheetHtml}
    ${trainingSheetHtml}

    <form id="fulfill-form" class="form-grid" data-id="${esc(order.id)}">
      <div class="quick-status">
        <span class="muted" style="font-size:.82rem;font-weight:700">Quick status:</span>
        <button type="button" class="btn ghost sm" data-quick-status="processing">Processing</button>
        <button type="button" class="btn ghost sm" data-quick-status="shipped">Shipped</button>
        <button type="button" class="btn ghost sm" data-quick-status="delivered">Delivered</button>
        ${trackLink ? `<a class="btn ghost sm" href="${esc(trackLink)}" target="_blank" rel="noopener">Track package ↗</a>` : ''}
      </div>
      <div class="form-row">
        <label>Fulfillment status
          <select name="fulfillmentStatus" id="f-status">
            ${['unfulfilled', 'processing', 'shipped', 'delivered', 'canceled'].map((s) => `<option value="${s}" ${order.fulfillment_status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </label>
        <label>Carrier
          <input name="trackingCarrier" id="f-carrier" value="${esc(order.tracking_carrier || '')}" placeholder="UPS, USPS, FedEx, DHL">
        </label>
      </div>
      <div class="form-row">
        <label>Tracking number
          <input name="trackingNumber" id="f-track-num" value="${esc(order.tracking_number || '')}" placeholder="1Z...">
        </label>
        <label>Tracking URL
          <input name="trackingUrl" id="f-track-url" value="${esc(order.tracking_url || '')}" placeholder="Auto-filled for UPS/USPS/FedEx/DHL">
        </label>
      </div>
      <label>Internal notes
        <textarea name="internalNotes" rows="2" placeholder="Serial numbers, packing notes, follow-ups">${esc(order.internal_notes || '')}</textarea>
      </label>
      ${order.shippingEditable !== false
        ? `<details class="ship-editor" ${order.shippingCheck?.complete ? '' : 'open'}>
        <summary>Edit shipping recipient &amp; address (unlocked until shipped)</summary>
        <div class="form-row">
          <label>Recipient name
            <input name="shippingName" value="${esc(order.shipping_name || order.customer_name || '')}" placeholder="Full name">
          </label>
          <label>Phone
            <input name="customerPhone" value="${esc(order.customer_phone || '')}" placeholder="+1 (555) 000-0000">
          </label>
        </div>
        <label>Address line 1
          <input name="shipLine1" value="${esc(addr.line1 || '')}" placeholder="Street address">
        </label>
        <label>Address line 2 (optional)
          <input name="shipLine2" value="${esc(addr.line2 || '')}" placeholder="Apt, suite, lab room">
        </label>
        <div class="form-row">
          <label>City
            <input name="shipCity" value="${esc(addr.city || '')}" placeholder="Austin">
          </label>
          <label>State / Province
            <input name="shipState" value="${esc(addr.state || '')}" placeholder="TX">
          </label>
        </div>
        <div class="form-row">
          <label>Postal code
            <input name="shipPostal" value="${esc(addr.postal_code || '')}" placeholder="78701">
          </label>
          <label>Country (2-letter)
            <input name="shipCountry" maxlength="2" value="${esc(addr.country || order.shipping_country || 'US')}" placeholder="US" style="text-transform:uppercase">
          </label>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn ghost sm" id="admin-verify-addr">Verify address</button>
          <span id="admin-verify-status" class="muted" style="font-size:.81rem">Format + US ZIP/city/state check (no street sent externally)</span>
        </div>
        <div id="admin-verify-box" hidden></div>
      </details>`
        : `<div class="hb-notice"><strong>Shipping address locked</strong> — order is already marked <span class="mono">${esc(order.fulfillment_status)}</span>. Tracking and internal notes can still be updated above.</div>`}
      ${order.customer_email ? `<label class="check-row"><input type="checkbox" name="sendTrackingEmail" id="f-send-email">Send tracking email from ${esc(fromEmail)} when status is “shipped”${emailConfigured ? '' : ' (preview mode)'}</label>` : ''}
      <button type="submit" class="btn primary wide">Save shipping &amp; fulfillment update</button>
    </form>

    <div class="drawer-section" style="margin:14px 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:#fafbfa">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        <strong>Referral &amp; Commission</strong>
        ${ambassadorSale ? `<span class="pill ${ambassadorSale.status === 'credited' || ambassadorSale.status === 'paid' ? 'ok' : ambassadorSale.status === 'needs_clawback' ? 'danger' : 'pending'}">${esc(ambassadorLabels[ambassadorSale.status] || ambassadorSale.status)}</span>` : '<span class="muted" style="font-size:.8rem">No referrer attached</span>'}
      </div>
      ${ambassadorSale ? `<p style="margin:0 0 8px;font-size:.86rem"><strong>${esc(formatIdentity(ambassadorSale.handle || ambassadorSale.memberRef))}</strong>${ambassadorSale.hbReferralCode ? ` <span class="mono muted">(${esc(ambassadorSale.hbReferralCode)})</span>` : ''} · <strong>${usd(ambassadorSale.commissionCents)}</strong> commission on ${usd(ambassadorSale.eligibleCents)} eligible (${esc(ambassadorSale.attributionSource || 'url')})</p>` : ''}
      ${ambassadorSale && (ambassadorSale.hbCreditStatus === 'credited' || ambassadorSale.reviewState === 'paid')
        ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="muted" style="font-size:.8rem">Credited / settled (${esc(ambassadorSale.settlementRef || 'HeartBadge Draw')}).</span>${ambassadorSale.hbCreditStatus === 'credited' ? `<button type="button" class="btn sm danger" data-ambassador-action="reverse_heartbadge" data-sale-id="${esc(ambassadorSale.entryId)}" data-sale-kind="checkout">Reverse in HeartBadge</button>` : ''}</div>`
        : `<form id="drawer-referrer-form" data-order-id="${esc(order.id)}" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input name="referrer" value="${esc(ambassadorSale?.handle || ambassadorSale?.referrerInput || '')}" placeholder="HeartBadge profile name or code" style="flex:1;min-width:190px">
            <button type="submit" class="btn sm primary">${ambassadorSale ? 'Update referrer' : 'Assign referrer'}</button>
            ${ambassadorSale ? `<button type="button" class="btn sm ghost" id="drawer-clear-referrer" data-order-id="${esc(order.id)}">Clear</button>` : ''}
            ${ambassadorSale && ['ready_to_credit', 'approved'].includes(ambassadorSale.status) ? `<button type="button" class="btn sm primary" data-ambassador-action="credit_heartbadge" data-sale-id="${esc(ambassadorSale.entryId)}" data-sale-kind="checkout">Credit ${usd(ambassadorSale.commissionCents)} to Draw</button>` : ''}
          </form>`}
    </div>

    ${threadHtml}

    <div class="timeline">
      <strong>Timeline (${events.length})</strong>
      ${events.length ? events.map((e) => `<div class="event"><span><strong>${esc(e.summary)}</strong></span><small>${esc(e.actor)} · ${esc(e.event_type)} · ${fmtDate(e.created_at)}</small></div>`).join('') : '<p class="muted" style="margin:0">No events logged yet.</p>'}
    </div>
  </div>`;

  $('#drawer').showModal();
  $('#close-drawer').onclick = () => $('#drawer').close();
  $('#copy-addr').onclick = () => navigator.clipboard?.writeText(addrText).then(() => toast('Shipping address copied.'));
  const copyLabelBtn = $('#copy-label-json');
  if (copyLabelBtn) {
    copyLabelBtn.onclick = () => {
      const payload = order.shippingLabel || {
        orderNumber: order.order_number,
        to_address: {
          name: order.shipping_name || order.customer_name || '',
          street1: addr.line1 || '',
          street2: addr.line2 || '',
          city: addr.city || '',
          state: addr.state || '',
          zip: addr.postal_code || '',
          country: addr.country || order.shipping_country || 'US',
          phone: order.customer_phone || '',
          email: order.customer_email || '',
        },
      };
      navigator.clipboard?.writeText(JSON.stringify(payload, null, 2)).then(() => toast('Label-ready shipping JSON copied.'));
    };
  }
  const jumpBtn = $('#jump-customer');
  if (jumpBtn) jumpBtn.onclick = () => openCustomer(order.customer_id);
  const trainingBtn = $('#training-complete-btn');
  if (trainingBtn) {
    trainingBtn.onclick = async () => {
      if (!confirm('Mark this Steadwell Academy training complete and issue the Steadwell Heart Badge?')) return;
      trainingBtn.disabled = true;
      trainingBtn.textContent = 'Issuing Heart Badge…';
      try {
        const res = await api(`/api/admin/orders/${encodeURIComponent(order.id)}/training`, {
          method: 'POST',
          body: JSON.stringify({ action: 'complete' }),
        });
        toast(`Training complete — Steadwell Heart Badge ${res.badge?.credentialId || 'issued'}.`);
        await loadAll();
        await openOrder(order.id);
      } catch (err) {
        trainingBtn.disabled = false;
        trainingBtn.textContent = 'Mark training complete & issue Steadwell Heart Badge';
        toast(err.message);
      }
    };
  }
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
  const copyRobotBtn = $('#copy-robot-json');
  if (copyRobotBtn) {
    copyRobotBtn.onclick = () => {
      const payload = {
        orderNumber: order.order_number,
        customer: { name: order.customer_name || null, email: order.customer_email || null },
        ...order.build,
      };
      navigator.clipboard?.writeText(JSON.stringify(payload, null, 2)).then(() => toast('Robotics build JSON copied.'));
    };
  }
  const autoFillTrackUrl = () => {
    const urlInput = $('#f-track-url');
    if (urlInput && !urlInput.value.trim()) {
      const guess = guessTrackingUrl($('#f-carrier').value, $('#f-track-num').value);
      if (guess) urlInput.value = guess;
    }
  };
  $('#f-carrier').addEventListener('blur', autoFillTrackUrl);
  $('#f-track-num').addEventListener('blur', autoFillTrackUrl);
  $$('[data-quick-status]').forEach((btn) => {
    btn.onclick = () => {
      $('#f-status').value = btn.dataset.quickStatus;
      autoFillTrackUrl();
      if (btn.dataset.quickStatus === 'shipped' && $('#f-send-email') && emailConfigured && $('#f-track-num').value.trim()) {
        $('#f-send-email').checked = true;
      }
    };
  });
  const verifyBtn = $('#admin-verify-addr');
  if (verifyBtn) {
    verifyBtn.onclick = async () => {
      const form = $('#fulfill-form');
      const fd = new FormData(form);
      const box = $('#admin-verify-box');
      const status = $('#admin-verify-status');
      verifyBtn.disabled = true;
      verifyBtn.textContent = 'Checking…';
      try {
        const res = await fetch('/api/shipping/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shippingName: fd.get('shippingName') || '',
            shippingAddress: {
              line1: fd.get('shipLine1') || '',
              line2: fd.get('shipLine2') || '',
              city: fd.get('shipCity') || '',
              state: fd.get('shipState') || '',
              postal_code: fd.get('shipPostal') || '',
              country: fd.get('shipCountry') || 'US',
            },
          }),
        });
        const v = await res.json();
        if (v.normalized) {
          form.shipLine1.value = v.normalized.line1;
          if (form.shipLine2) form.shipLine2.value = v.normalized.line2 || '';
          form.shipCity.value = v.normalized.city;
          form.shipState.value = v.normalized.state;
          form.shipPostal.value = v.normalized.postal_code;
          form.shipCountry.value = v.normalized.country;
        }
        const notes = [...(v.errors || []), ...(v.warnings || [])];
        if (v.ok && v.verified && !notes.length) {
          status.textContent = 'Verified';
          box.className = 'hb-alert is-ok';
          box.innerHTML = `Address format &amp; ZIP match verified (${esc(v.normalized.city)}, ${esc(v.normalized.state)} ${esc(v.normalized.postal_code)}).`;
          box.hidden = false;
        } else if (v.ok) {
          status.textContent = v.zipMatched ? 'Format & ZIP OK' : 'Format OK';
          box.className = 'hb-notice';
          box.innerHTML = `${notes.length ? notes.map((n) => `<div>• ${esc(n)}</div>`).join('') : 'Format looks valid.'}${v.suggested ? ` <button type="button" class="btn ghost sm" style="margin-top:6px" id="admin-apply-suggested">Use ${esc(v.suggested.city)}, ${esc(v.suggested.state)}</button>` : ''}`;
          box.hidden = false;
        } else {
          status.textContent = 'Needs fix';
          box.className = 'hb-alert is-err';
          box.innerHTML = `${notes.map((n) => `<div>• ${esc(n)}</div>`).join('')}${v.suggested ? ` <button type="button" class="btn ghost sm" style="margin-top:6px" id="admin-apply-suggested">Use ${esc(v.suggested.city)}, ${esc(v.suggested.state)}</button>` : ''}`;
          box.hidden = false;
        }
        const applyBtn = $('#admin-apply-suggested');
        if (applyBtn && v.suggested) {
          applyBtn.onclick = () => {
            form.shipCity.value = v.suggested.city;
            form.shipState.value = v.suggested.state;
            box.hidden = true;
            status.textContent = `Updated to ${v.suggested.city}, ${v.suggested.state}`;
          };
        }
      } catch {
        status.textContent = 'Verification unavailable';
      } finally {
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'Verify address';
      }
    };
  }
  $('#fulfill-form').onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      autoFillTrackUrl();
      const fd = new FormData(ev.currentTarget);
      const raw = Object.fromEntries(fd.entries());
      const body = {
        fulfillmentStatus: raw.fulfillmentStatus,
        trackingCarrier: raw.trackingCarrier,
        trackingNumber: raw.trackingNumber,
        trackingUrl: raw.trackingUrl,
        internalNotes: raw.internalNotes,
        sendTrackingEmail: Boolean($('#f-send-email')?.checked),
      };
      if (order.shippingEditable !== false) {
        body.shippingName = raw.shippingName;
        body.customerPhone = raw.customerPhone;
        const anyAddr = Boolean((raw.shipLine1 || '').trim() || (raw.shipCity || '').trim() || (raw.shipPostal || '').trim());
        if (anyAddr) {
          body.shippingAddress = {
            line1: raw.shipLine1 || '',
            line2: raw.shipLine2 || '',
            city: raw.shipCity || '',
            state: raw.shipState || '',
            postal_code: raw.shipPostal || '',
            country: (raw.shipCountry || 'US').toUpperCase(),
          };
        }
      }
      const updated = await api(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      if (updated.emailResult) {
        toast(updated.emailResult.sent ? `Saved & emailed from ${fromEmail}.` : `Saved (${updated.emailResult.reason || 'email skipped'}).`);
      } else {
        toast('Shipping & fulfillment saved.');
      }
      await loadAll();
      await openOrder(order.id);
    } catch (err) {
      toast(err.message);
    }
  };
  const visSel = $('#m-vis');
  const sendBtn = $('#m-send-btn');
  const incShipRow = $('#m-inc-ship-row');
  const syncComposer = () => {
    if (!visSel || !sendBtn) return;
    const v = visSel.value;
    if (incShipRow) incShipRow.hidden = v !== 'shared_email';
    sendBtn.textContent = v === 'internal'
      ? 'Log internal note (hidden from member & CoRA)'
      : v === 'shared'
        ? 'Post shared message to My Orders'
        : emailConfigured ? `Send email from ${fromEmail}` : 'Post & log email (preview mode)';
  };
  if (visSel) visSel.addEventListener('change', syncComposer);
  $$('[data-qr-idx]').forEach((btn) => {
    btn.onclick = () => {
      const [, topic, loop, subj, msg] = quickReplies[Number(btn.dataset.qrIdx)];
      $('#m-topic').value = topic;
      $('#m-loop').value = loop;
      $('#m-subject').value = subj;
      $('#m-body').value = msg;
      $('#m-body').focus();
    };
  });
  const msgForm = $('#admin-msg-form');
  $$('[data-send-queued]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = 'Sending…';
      try {
        const res = await api(`/api/admin/orders/${encodeURIComponent(order.id)}/messages/${encodeURIComponent(btn.dataset.sendQueued)}/send`, { method: 'POST' });
        toast(res.emailResult?.sent ? `Sent from ${fromEmail} via ${res.emailResult.provider}.` : (res.emailResult?.reason || 'Email not sent.'));
        await loadAll();
        await openOrder(order.id, { focusThread: true });
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Send email now';
        toast(err.message);
      }
    };
  });
  if (msgForm) {
    msgForm.onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        const mode = visSel.value;
        const payload = {
          visibility: mode === 'internal' ? 'internal' : 'shared',
          sendEmail: mode === 'shared_email',
          topic: $('#m-topic').value,
          loopStatus: $('#m-loop').value,
          subject: $('#m-subject').value,
          body: $('#m-body').value,
          includeShipping: Boolean($('#m-inc-ship')?.checked),
        };
        const res = await api(`/api/admin/orders/${encodeURIComponent(order.id)}/messages`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast(res.emailResult?.sent ? `Message posted & emailed via ${res.emailResult.provider}.` : 'Message saved to order thread.');
        await loadAll();
        await openOrder(order.id, { focusThread: true });
      } catch (err) {
        toast(err.message);
      }
    };
  }
  if (focusThread) {
    requestAnimationFrame(() => $('#order-thread-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
}

function openCustomer(id) {
  const c = state.customers.find((x) => x.id === id);
  if (!c) return;
  const custOrders = state.orders.filter((o) => o.customer_id === c.id || (c.email && o.customer_email === c.email));
  $('#drawer-body').innerHTML = `<div class="drawer-inner">
    <div class="drawer-head">
      <div>
        <h2 id="drawer-title">${esc(c.name || c.email)}</h2>
        <p class="muted" style="margin:4px 0 0">${esc(c.email)} · ${esc(c.phone || 'No phone')}</p>
        ${c.heartbadge_handle ? `<div class="pill-row"><span class="pill ok">♥ ${esc(formatIdentity(c.heartbadge_handle))}</span></div>` : ''}
      </div>
      <button type="button" class="btn ghost sm" id="close-drawer">Close</button>
    </div>
    <p style="margin:0"><strong>${c.order_count || 0}</strong> paid orders · <strong>${usd(c.lifetime_spent_cents)}</strong> lifetime spend · Last order ${fmtDate(c.last_order_at)}</p>
    <div class="drawer-section">
      <strong>Order history (${custOrders.length})</strong>
      ${custOrders.length
        ? custOrders.map((o) => `<button type="button" class="order-mini" data-jump-order="${esc(o.id)}">
            <span><strong class="mono">${esc(o.order_number)}</strong><br><span class="muted" style="font-size:.79rem">${fmtDate(o.created_at)} · ${esc((o.items || []).map((i) => i.name).join(', ').slice(0, 56))}</span></span>
            <span style="display:grid;justify-items:end;gap:4px"><strong>${usd(o.total_cents)}</strong><span class="pill ${esc(o.status)}">${esc(o.status.replace('_', ' '))}</span></span>
          </button>`).join('')
        : '<span class="muted">No orders linked yet.</span>'}
    </div>
    <form id="cust-form" class="form-grid">
      <label>Tags (comma separated)
        <input name="tags" value="${esc(c.tags || '')}" placeholder="vip, beta, press, founder">
      </label>
      <label>CRM notes
        <textarea name="notes" rows="4" placeholder="Support context, outreach notes">${esc(c.notes || '')}</textarea>
      </label>
      <button type="submit" class="btn primary wide">Save customer</button>
    </form>
  </div>`;
  $('#drawer').showModal();
  $('#close-drawer').onclick = () => $('#drawer').close();
  $$('[data-jump-order]').forEach((btn) => {
    btn.onclick = () => openOrder(btn.dataset.jumpOrder).catch((e) => toast(e.message));
  });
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
  const cols = [
    'order_number', 'stripe_mode', 'status', 'fulfillment_status', 'payment_plan',
    'customer_name', 'customer_email', 'customer_phone', 'heartbadge_handle',
    'shipping_name', 'shipping_phone', 'shipping_line1', 'shipping_line2',
    'shipping_city', 'shipping_state', 'shipping_postal_code', 'shipping_country', 'address_complete',
    'package_contents', 'has_optical_rx', 'purpose', 'promo_code',
    'subtotal_usd', 'discount_usd', 'shipping_usd', 'tax_usd', 'total_usd',
    'tracking_carrier', 'tracking_number', 'tracking_url', 'created_at',
  ];
  const lines = [cols.join(',')];
  for (const o of rows) {
    const a = o.shippingAddress || {};
    lines.push([
      o.order_number,
      o.stripe_mode,
      o.status,
      o.fulfillment_status,
      o.meta?.paymentPlan || (o.meta?.hasAccess ? 'subscription' : 'payment'),
      o.customer_name || '',
      o.customer_email || '',
      o.customer_phone || '',
      o.meta?.heartbadgeHandle || '',
      o.shipping_name || o.customer_name || '',
      o.customer_phone || '',
      a.line1 || '',
      a.line2 || '',
      a.city || '',
      a.state || '',
      a.postal_code || '',
      a.country || o.shipping_country || '',
      o.meta?.hasShippable === false ? 'digital' : (o.meta?.addressComplete ? 'yes' : 'missing'),
      (o.items || []).map((i) => `${i.name} x${i.quantity || 1}`).join('; '),
      o.meta?.hasSightLens ? (o.meta?.rxMode || 'yes') : 'no',
      o.purpose || '',
      o.promo_code || '',
      ((o.subtotal_cents || 0) / 100).toFixed(2),
      ((o.discount_cents || 0) / 100).toFixed(2),
      ((o.shipping_cents || 0) / 100).toFixed(2),
      ((o.tax_cents || 0) / 100).toFixed(2),
      ((o.total_cents || 0) / 100).toFixed(2),
      o.tracking_carrier || '',
      o.tracking_number || '',
      o.tracking_url || '',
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
  const seg = ev.target.closest('[data-seg]');
  if (seg) { queueSegment = seg.dataset.seg; render(); return; }
  const mseg = ev.target.closest('[data-mseg]');
  if (mseg) { messageSegment = mseg.dataset.mseg; render(); return; }
  const t = ev.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; render(); return; }
  const clearRefBtn = ev.target.closest('#drawer-clear-referrer');
  if (clearRefBtn) {
    if (!window.confirm('Clear referrer and remove pending commission from this order?')) return;
    const orderId = clearRefBtn.dataset.orderId;
    clearRefBtn.disabled = true;
    api('/api/admin/ambassadors', { method: 'PATCH', body: JSON.stringify({ action: 'assign_referrer', orderId, referrer: '' }) })
      .then(() => Promise.all([loadAll(), openOrder(orderId)]))
      .then(() => toast('Referrer cleared.'))
      .catch((e) => { toast(e.message); clearRefBtn.disabled = false; });
    return;
  }
  const ambAction = ev.target.closest('[data-ambassador-action]');
  if (ambAction) {
    const action = ambAction.dataset.ambassadorAction;
    const entryId = ambAction.dataset.saleId;
    const kind = ambAction.dataset.saleKind;
    let settlementRef = '';
    let reason = '';
    if (action === 'record_paid') {
      settlementRef = window.prompt('External USD settlement reference (enter only after payment has been sent):')?.trim();
      if (!settlementRef) return;
    }
    if (action === 'reverse_heartbadge') {
      reason = window.prompt('Reason for clawback / reversal in HeartBadge:', 'Order refunded or disputed')?.trim();
      if (!reason) return;
    }
    const prompts = {
      verify_payment: 'Recheck this invoice payment with Stripe?',
      credit_heartbadge: 'Credit this commission immediately into the member’s HeartBadge Draw balance?',
      reverse_heartbadge: 'Reverse this commission in HeartBadge? Any amount already drawn/spent will be logged as ambassador debt.',
      reject: 'Reject this referral commission?',
      approve: 'Approve this commission?',
      record_paid: 'Confirm the payout was completed outside the shop and record settlement?',
    };
    if (!window.confirm(prompts[action] || 'Continue?')) return;
    ambAction.disabled = true;
    api('/api/admin/ambassadors', {
      method: 'PATCH',
      body: JSON.stringify({ action, entryId, kind, settlementRef, reason, confirmReviewed: true }),
    })
      .then(() => loadAll())
      .then(() => ($('#drawer')?.open && kind === 'checkout' ? openOrder(entryId) : null))
      .then(() => toast(action === 'credit_heartbadge' ? 'Credited to HeartBadge Draw.' : action === 'reverse_heartbadge' ? 'Commission reversed in HeartBadge.' : 'Commission review saved.'))
      .catch((e) => { toast(e.message); ambAction.disabled = false; });
    return;
  }
  const orderRow = ev.target.closest('[data-order-id]');
  if (orderRow) { openOrder(orderRow.dataset.orderId, { focusThread: orderRow.dataset.focusThread === '1' }).catch((e) => toast(e.message)); return; }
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
  if (ev.target.id === 'assign-referrer-form') {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const orderId = String(fd.get('orderId') || '').trim();
    const referrer = String(fd.get('referrer') || '').trim();
    api('/api/admin/ambassadors', { method: 'PATCH', body: JSON.stringify({ action: 'assign_referrer', orderId, referrer }) })
      .then(() => { ev.target.reset(); return loadAll(); })
      .then(() => toast(referrer ? `Referrer assigned to ${orderId}.` : `Referrer cleared from ${orderId}.`))
      .catch((e) => toast(e.message));
    return;
  }
  if (ev.target.id === 'drawer-referrer-form') {
    ev.preventDefault();
    const orderId = ev.target.dataset.orderId;
    const fd = new FormData(ev.target);
    const referrer = String(fd.get('referrer') || '').trim();
    api('/api/admin/ambassadors', { method: 'PATCH', body: JSON.stringify({ action: 'assign_referrer', orderId, referrer }) })
      .then(() => Promise.all([loadAll(), openOrder(orderId)]))
      .then(() => toast(referrer ? 'Referrer updated.' : 'Referrer cleared.'))
      .catch((e) => toast(e.message));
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
  const payload = Object.fromEntries(fd.entries());
  api('/api/admin/promos', { method: 'POST', body: JSON.stringify(payload) })
    .then(() => {
      promoDiscountType = 'fixed_amount';
      return loadAll();
    })
    .then(() => toast('Coupon code created and synced.'))
    .catch((e) => toast(e.message));
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'hb-code-input') { ev.target.value = formatHeartCode(ev.target.value); return; }
  if (ev.target.id === 'q-input') {
    filters.q = ev.target.value;
    $('#content').innerHTML = tab === 'customers' ? renderCustomersTable() : tab === 'messages' ? renderMessagesInbox() : renderOrdersTable(filteredOrders());
  }
});

document.addEventListener('change', (ev) => {
  if (ev.target.id === 'mode-filter') { filters.mode = ev.target.value; render(); }
  if (ev.target.id === 'status-filter') { filters.status = ev.target.value; render(); }
  if (ev.target.id === 'fulfillment-filter') { filters.fulfillment = ev.target.value; render(); }
  if (ev.target.id === 'promo-type-select') {
    promoDiscountType = ev.target.value;
    const isPct = promoDiscountType === 'percent_off';
    const pctWrap = $('#promo-pct-wrap');
    const fixedWrap = $('#promo-fixed-wrap');
    if (pctWrap) {
      pctWrap.hidden = !isPct;
      const pctInput = pctWrap.querySelector('input');
      if (pctInput) pctInput.required = isPct;
    }
    if (fixedWrap) fixedWrap.hidden = isPct;
  }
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
