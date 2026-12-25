// Trellis-aligned order matter threads, tagged SHA-256 hash provenance,
// open-loop state tracking, and privacy-scoped CoRA member context builder.
// Mirrors conventions from WebGPU-Local-AI-Chat (Trellis WAL + hashProvenance)
// and heartbeat-landing/shared/cora.ts (member audience + redaction boundaries).

export const MESSAGE_TOPICS = ['shipping', 'optical_rx', 'robotics', 'billing', 'access', 'general'];
export const MESSAGE_VISIBILITIES = ['shared', 'internal'];
export const LOOP_STATUSES = ['none', 'open_you_owe', 'open_they_owe', 'resolved'];

export const TOPIC_LABELS = {
  shipping: 'Shipping & address',
  optical_rx: 'Optical Rx & lenses',
  robotics: 'Robotics build / PO',
  billing: 'Billing & receipt',
  access: 'Steadwell Access',
  general: 'General',
};

export const LOOP_LABELS = {
  none: 'Log only',
  open_you_owe: 'Awaiting Steadwell',
  open_they_owe: 'Awaiting customer',
  resolved: 'Resolved',
};

const enc = new TextEncoder();

export function sanitizeTopic(raw, fallback = 'general') {
  const s = String(raw || '').trim().toLowerCase();
  return MESSAGE_TOPICS.includes(s) ? s : fallback;
}

export function sanitizeVisibility(raw, fallback = 'shared') {
  const s = String(raw || '').trim().toLowerCase();
  return MESSAGE_VISIBILITIES.includes(s) ? s : fallback;
}

export function sanitizeLoopStatus(raw, fallback = 'none') {
  const s = String(raw || '').trim().toLowerCase();
  return LOOP_STATUSES.includes(s) ? s : fallback;
}

export function sanitizeShippingAddress(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const line1 = clean(raw.line1, 140);
  const line2 = clean(raw.line2, 140);
  const city = clean(raw.city, 80);
  const country = clean(raw.country || 'US', 2).toUpperCase() || 'US';
  const rawState = clean(raw.state, 40);
  const state = country === 'US' && rawState.length === 2 ? rawState.toUpperCase() : rawState;
  const postal_code = clean(raw.postal_code || raw.postalCode, 24).toUpperCase();
  if (!line1 || !city || !postal_code) return null;
  return { line1, ...(line2 ? { line2 } : {}), city, state, postal_code, country };
}

export function inspectShippingAddress(addr, name = '', phone = '') {
  const missing = [];
  if (!String(name || '').trim()) missing.push('name');
  if (!String(addr?.line1 || '').trim()) missing.push('street');
  if (!String(addr?.city || '').trim()) missing.push('city');
  const country = String(addr?.country || 'US').trim().toUpperCase() || 'US';
  if (country === 'US' && !String(addr?.state || '').trim()) missing.push('state');
  if (!String(addr?.postal_code || '').trim()) missing.push('postal_code');
  return {
    complete: missing.length === 0,
    missingFields: missing,
    formatted: formatShippingAddressLines(addr, name),
    country,
    hasPhone: Boolean(String(phone || '').trim()),
  };
}

export const US_STATES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'PR', 'VI', 'GU', 'AS', 'MP', 'AA', 'AE', 'AP',
]);

export function validateShippingAddressFormat(raw, name = '') {
  const errors = [];
  const warnings = [];
  const normalized = sanitizeShippingAddress(raw);
  const recipient = String(name || '').replace(/\s+/g, ' ').trim();
  const country = String(raw?.country || 'US').trim().toUpperCase() || 'US';

  if (!recipient) warnings.push('Recipient name is blank.');
  if (!String(raw?.line1 || '').trim()) errors.push('Street address (line 1) is required.');
  if (!String(raw?.city || '').trim()) errors.push('City is required.');
  if (!String(raw?.postal_code || raw?.postalCode || '').trim()) errors.push('Postal / ZIP code is required.');

  if (country === 'US') {
    const st = String(raw?.state || '').trim().toUpperCase();
    const zip = String(raw?.postal_code || raw?.postalCode || '').trim();
    if (!st) errors.push('US state code is required (e.g. NV, TX, MA).');
    else if (!US_STATES.has(st)) errors.push(`"${st}" is not a valid 2-letter US state or territory code.`);
    if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) errors.push(`US ZIP code "${zip}" must be 5 digits (or 12345-6789).`);
  }

  const line1 = String(raw?.line1 || '').trim();
  if (line1) {
    if (/^\s*p\.?\s*o\.?\s*box\b/i.test(line1)) {
      warnings.push('PO Box detected — UPS/FedEx cannot deliver to PO Boxes (use USPS).');
    } else if (!/\d/.test(line1)) {
      warnings.push('Street address has no building/house number — double-check before printing label.');
    }
    if (!String(raw?.line2 || '').trim() && /\b(apt|apartment|unit|suite|ste|#)\b/i.test(line1) === false && line1.length > 42) {
      warnings.push('Long street line — verify apartment/suite # is separated into Line 2.');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    normalized,
  };
}

export function buildShippingLabelPayload(order, addr) {
  return {
    orderNumber: order.order_number,
    to_address: {
      name: order.shipping_name || order.customer_name || '',
      street1: addr?.line1 || '',
      street2: addr?.line2 || '',
      city: addr?.city || '',
      state: addr?.state || '',
      zip: addr?.postal_code || '',
      country: addr?.country || order.shipping_country || 'US',
      phone: order.customer_phone || '',
      email: order.customer_email || '',
    },
    items: (order.items || []).map((i) => ({
      sku: i.sku || i.key || '',
      name: i.name || '',
      quantity: i.quantity || 1,
    })),
    carrier: order.tracking_carrier || null,
    trackingNumber: order.tracking_number || null,
  };
}

export function formatShippingAddressLines(addr, name = '') {
  if (!addr) return '';
  return [
    name,
    addr.line1,
    addr.line2,
    `${addr.city || ''}${addr.state ? ', ' + addr.state : ''} ${addr.postal_code || ''}`.trim(),
    addr.country,
  ].filter(Boolean).join('\n');
}

export async function sha256Tagged(input) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(String(input ?? '')));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hex}`;
}

export async function computeMessageContentHash({ orderId, topic, senderRole, visibility, subject, body, prevHash, createdAt }) {
  const canonical = JSON.stringify({
    v: 'steadwell.order-msg.v1',
    orderId,
    topic,
    senderRole,
    visibility,
    subject: subject || '',
    body,
    prevHash: prevHash || null,
    createdAt,
  });
  return sha256Tagged(canonical);
}

export function summarizeOpenLoopState(messages = []) {
  // Walk messages chronologically; latest message with an explicit loop_status governs the order's open loop.
  let openLoop = { status: 'none', topic: null, updatedAt: null, awaiting: null };
  let openCount = 0;
  const openTopics = new Set();
  for (const m of messages) {
    if (m.visibility === 'internal') continue;
    const status = m.loop_status || m.loopStatus || 'none';
    if (status === 'open_you_owe' || status === 'open_they_owe') {
      openLoop = {
        status,
        topic: m.topic || 'general',
        updatedAt: m.created_at || m.createdAt || null,
        awaiting: status === 'open_you_owe' ? 'steadwell' : 'member',
      };
      openTopics.add(m.topic || 'general');
      openCount += 1;
    } else if (status === 'resolved') {
      openLoop = {
        status: 'resolved',
        topic: m.topic || 'general',
        updatedAt: m.created_at || m.createdAt || null,
        awaiting: null,
      };
      openTopics.delete(m.topic || 'general');
    }
  }
  return {
    ...openLoop,
    openTopics: [...openTopics],
    hasOpenLoop: openLoop.status === 'open_you_owe' || openLoop.status === 'open_they_owe',
    messageCount: messages.length,
    openEventCount: openCount,
  };
}

export function formatMessageForClient(row, { includeInternal = false } = {}) {
  if (!row) return null;
  if (!includeInternal && row.visibility === 'internal') return null;
  return {
    id: row.id,
    orderId: row.order_id || row.orderId,
    topic: row.topic || 'general',
    topicLabel: TOPIC_LABELS[row.topic] || 'General',
    senderRole: row.sender_role || row.senderRole,
    senderLabel: row.sender_label || row.senderLabel || '',
    visibility: row.visibility || 'shared',
    subject: row.subject || '',
    body: row.body || '',
    loopStatus: row.loop_status || row.loopStatus || 'none',
    loopLabel: LOOP_LABELS[row.loop_status || row.loopStatus || 'none'] || 'Log only',
    emailSent: Boolean(row.email_sent || row.emailSent),
    emailProvider: row.email_provider || row.emailProvider || null,
    prevHash: row.prev_hash || row.prevHash || null,
    contentHash: row.content_hash || row.contentHash || null,
    createdAt: row.created_at || row.createdAt || null,
  };
}

export async function listOrderMessages(db, orderId, { includeInternal = false } = {}) {
  if (!db || !orderId) return [];
  try {
    const query = includeInternal
      ? `SELECT * FROM order_messages WHERE order_id = ? ORDER BY created_at ASC, rowid ASC`
      : `SELECT * FROM order_messages WHERE order_id = ? AND visibility = 'shared' ORDER BY created_at ASC, rowid ASC`;
    const res = await db.prepare(query).bind(orderId).all();
    return (res.results || []).map((r) => formatMessageForClient(r, { includeInternal })).filter(Boolean);
  } catch {
    return [];
  }
}

export async function appendOrderMessage(db, {
  orderId,
  memberRef = null,
  topic = 'general',
  senderRole,
  senderLabel = '',
  visibility = 'shared',
  subject = '',
  body,
  loopStatus = 'none',
  emailSent = false,
  emailProvider = null,
  emailMessageId = null,
}) {
  const cleanBody = String(body || '').trim().slice(0, 2000);
  if (!cleanBody) throw new Error('Message body is required.');
  const cleanSubject = String(subject || '').trim().slice(0, 140);
  const cleanTopic = sanitizeTopic(topic);
  const cleanVisibility = senderRole === 'member' ? 'shared' : sanitizeVisibility(visibility);
  const cleanLoop = cleanVisibility === 'internal' ? 'none' : sanitizeLoopStatus(loopStatus);
  const createdAt = new Date().toISOString();
  const id = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;

  let prevHash = null;
  try {
    const prev = await db.prepare(
      `SELECT content_hash FROM order_messages WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`
    ).bind(orderId).first();
    if (prev?.content_hash) prevHash = prev.content_hash;
  } catch {}

  const contentHash = await computeMessageContentHash({
    orderId,
    topic: cleanTopic,
    senderRole,
    visibility: cleanVisibility,
    subject: cleanSubject,
    body: cleanBody,
    prevHash,
    createdAt,
  });

  await db.prepare(
    `INSERT INTO order_messages (
      id, order_id, member_ref, topic, sender_role, sender_label,
      visibility, subject, body, loop_status, email_sent, email_provider,
      email_message_id, prev_hash, content_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      orderId,
      memberRef || null,
      cleanTopic,
      senderRole,
      String(senderLabel || '').slice(0, 120),
      cleanVisibility,
      cleanSubject,
      cleanBody,
      cleanLoop,
      emailSent ? 1 : 0,
      emailProvider || null,
      emailMessageId || null,
      prevHash,
      contentHash,
      createdAt
    )
    .run();

  return formatMessageForClient({
    id,
    order_id: orderId,
    member_ref: memberRef,
    topic: cleanTopic,
    sender_role: senderRole,
    sender_label: senderLabel,
    visibility: cleanVisibility,
    subject: cleanSubject,
    body: cleanBody,
    loop_status: cleanLoop,
    email_sent: emailSent ? 1 : 0,
    email_provider: emailProvider,
    email_message_id: emailMessageId,
    prev_hash: prevHash,
    content_hash: contentHash,
    created_at: createdAt,
  }, { includeInternal: true });
}

export async function listOpenMessageThreads(db, limit = 100) {
  if (!db) return [];
  try {
    const res = await db.prepare(
      `SELECT m.*, o.order_number, o.customer_name, o.customer_email, o.status AS order_status, o.fulfillment_status
       FROM order_messages m
       JOIN orders o ON o.id = m.order_id
       WHERE m.visibility = 'shared'
       ORDER BY m.created_at ASC, m.rowid ASC`
    ).all();
    const byOrder = new Map();
    for (const row of res.results || []) {
      const bucket = byOrder.get(row.order_id) || {
        orderId: row.order_id,
        orderNumber: row.order_number,
        customerName: row.customer_name || row.customer_email || 'Guest',
        customerEmail: row.customer_email || null,
        orderStatus: row.order_status,
        fulfillmentStatus: row.fulfillment_status,
        messages: [],
      };
      bucket.messages.push(formatMessageForClient(row, { includeInternal: false }));
      byOrder.set(row.order_id, bucket);
    }
    const threads = [];
    for (const t of byOrder.values()) {
      const loop = summarizeOpenLoopState(t.messages);
      const last = t.messages[t.messages.length - 1] || null;
      threads.push({
        orderId: t.orderId,
        orderNumber: t.orderNumber,
        customerName: t.customerName,
        customerEmail: t.customerEmail,
        orderStatus: t.orderStatus,
        fulfillmentStatus: t.fulfillmentStatus,
        topic: last?.topic || 'general',
        topicLabel: TOPIC_LABELS[last?.topic || 'general'] || 'General',
        loopStatus: loop.status,
        loopLabel: LOOP_LABELS[loop.status] || 'Log only',
        awaiting: loop.awaiting,
        hasOpenLoop: loop.hasOpenLoop,
        messageCount: t.messages.length,
        lastMessageAt: last?.createdAt || null,
        lastSenderRole: last?.senderRole || null,
        lastPreview: last ? (last.subject || last.body).slice(0, 120) : '',
      });
    }
    threads.sort((a, b) => {
      const rank = (x) => (x.awaiting === 'steadwell' ? 0 : x.awaiting === 'member' ? 1 : 2);
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      return String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || ''));
    });
    return threads.slice(0, limit);
  } catch {
    return [];
  }
}

// Future CoRA private-context adapter (strictly scoped to one verified HeartBadge memberRef).
// Redacts admin internal notes, Stripe IDs/tokens, and raw base64 Rx file payloads.
export function buildCoraMemberShopContext({ memberSession, formattedOrders = [], includeMessages = true }) {
  const redactionsApplied = [
    'internal_admin_notes',
    'stripe_payment_intent_and_session_ids',
    'raw_optical_rx_file_bytes',
    'other_member_records',
  ];

  const matters = formattedOrders.map((o) => {
    const sharedMessages = includeMessages ? (o.messages || []).filter((m) => m.visibility !== 'internal') : [];
    const loop = o.openLoop || summarizeOpenLoopState(sharedMessages);
    const shippingCityState = o.shippingAddress
      ? [o.shippingAddress.city, o.shippingAddress.state, o.shippingAddress.country].filter(Boolean).join(', ')
      : null;

    return {
      matterId: `order:${o.orderNumber}`,
      kind: o.roboticsSummary ? 'robotics_order' : o.sightLensSummary ? 'optical_hardware_order' : o.accessSummary ? 'subscription_order' : 'hardware_order',
      orderNumber: o.orderNumber,
      paymentStatus: o.status,
      fulfillmentStatus: o.fulfillmentStatus,
      editable: Boolean(o.editable),
      createdAt: o.createdAt,
      totals: {
        currency: o.currency || 'usd',
        subtotalCents: o.subtotalCents || 0,
        discountCents: o.discountCents || 0,
        shippingCents: o.shippingCents || 0,
        taxCents: o.taxCents || 0,
        totalCents: o.totalCents || 0,
      },
      items: (o.items || []).map((i) => ({ name: i.name, sku: i.sku || null, quantity: i.quantity || 1 })),
      shipping: {
        destinationRegion: shippingCityState,
        carrier: o.trackingCarrier || null,
        trackingNumber: o.trackingNumber || null,
        trackingUrl: o.trackingUrl || null,
        shippedAt: o.shippedAt || null,
        deliveredAt: o.deliveredAt || null,
      },
      optical: o.sightLensSummary
        ? {
            summary: o.sightLensSummary.summary,
            rxMode: o.sightLensSummary.rxMode,
            needsRx: Boolean(o.sightLensSummary.needsRx),
            rxFileAttached: Boolean(o.sightLensSummary.rxFileName),
            singlePackage: true,
          }
        : null,
      access: o.accessSummary ? { planId: o.accessSummary.planId, interval: o.accessSummary.interval, label: o.accessSummary.label } : null,
      robotics: o.roboticsSummary || null,
      openLoop: {
        status: loop.status,
        awaiting: loop.awaiting,
        topic: loop.topic,
        openTopics: loop.openTopics || [],
      },
      threadSummary: {
        sharedMessageCount: (o.messages || []).filter((m) => m.visibility !== 'internal').length,
        headHash: o.threadHeadHash || null,
        recentMessages: sharedMessages.slice(-8).map((m) => ({
          id: m.id,
          topic: m.topic,
          senderRole: m.senderRole,
          subject: m.subject,
          body: m.body,
          loopStatus: m.loopStatus,
          contentHash: m.contentHash,
          createdAt: m.createdAt,
        })),
      },
    };
  });

  const openLoops = matters
    .filter((m) => m.openLoop.status === 'open_you_owe' || m.openLoop.status === 'open_they_owe')
    .map((m) => ({
      matterId: m.matterId,
      orderNumber: m.orderNumber,
      status: m.openLoop.status,
      awaiting: m.openLoop.awaiting,
      topic: m.openLoop.topic,
    }));

  return {
    schema: 'steadwell.cora.shop_context.v1',
    audience: 'member',
    surface: 'dashboard',
    privateMode: true,
    consentScopes: includeMessages
      ? ['shop_orders_metadata', 'shop_orders_messages']
      : ['shop_orders_metadata'],
    member: {
      memberRef: memberSession.memberRef,
      displayId: memberSession.displayId || memberSession.handle || null,
      badgeTier: memberSession.badgeTier || null,
      founder: Boolean(memberSession.founder),
    },
    redactionsApplied,
    generatedAt: new Date().toISOString(),
    metrics: {
      matterCount: matters.length,
      openLoopCount: openLoops.length,
      awaitingMemberCount: openLoops.filter((l) => l.awaiting === 'member').length,
      awaitingSteadwellCount: openLoops.filter((l) => l.awaiting === 'steadwell').length,
      rxNeededCount: matters.filter((m) => m.optical?.needsRx).length,
    },
    openLoops,
    matters,
  };
}
