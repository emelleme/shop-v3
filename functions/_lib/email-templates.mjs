// Transactional email templates (HTML + plain text) and provider-ready sender
// for Steadwell Shop v3 (supports Cloudflare Email Sending binding or Resend API).

const DEFAULT_FROM_EMAIL = 'no-reply@steadwell.solutions';
const DEFAULT_FROM_NAME = 'Steadwell Solutions';
const DEFAULT_REPLY_TO = 'support@steadwell.solutions';
const ACADEMY_URL = 'https://steadwell.solutions/start';
const SHOP_URL = 'https://shop.steadwell.solutions';
const ORDERS_PORTAL_URL = 'https://shop.steadwell.solutions/#orders';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const usd = (cents) => ((cents || 0) / 100).toLocaleString('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: (cents || 0) % 100 ? 2 : 0,
});

function layoutHtml({ preheader, eyebrow, heading, bodyHtml, ctaLabel = '', ctaUrl = '', footerNote = '' }) {
  const ctaBlock = ctaLabel && ctaUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px"><tr><td style="border-radius:10px;background:#14281d"><a href="${esc(ctaUrl)}" target="_blank" rel="noopener" style="display:inline-block;padding:13px 22px;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:-0.01em">${esc(ctaLabel)}</a></td></tr></table>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f5f2;color:#141b16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f5f2;padding:28px 14px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e1e6df">
        <tr>
          <td style="background:#14281d;padding:22px 28px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.03em">Steadwell <span style="font-weight:400;color:#b7dcc2">Solutions</span></td>
                <td align="right" style="color:#a7d9b6;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase">${esc(eyebrow)}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 28px 24px">
            <h1 style="margin:0 0 12px;font-size:24px;line-height:1.22;letter-spacing:-0.03em;color:#132118">${esc(heading)}</h1>
            <div style="font-size:15px;line-height:1.58;color:#39443d">${bodyHtml}</div>
            ${ctaBlock}
          </td>
        </tr>
        <tr>
          <td style="background:#f7f9f6;padding:18px 28px;border-top:1px solid #e5eae3;font-size:12.5px;line-height:1.55;color:#5d6861">
            ${footerNote ? `<p style="margin:0 0 8px">${esc(footerNote)}</p>` : ''}
            <p style="margin:0">Sent from <span style="font-family:ui-monospace,Menlo,monospace">${DEFAULT_FROM_EMAIL}</span>. Need help or want to message us? Open <a href="${ORDERS_PORTAL_URL}" style="color:#205e3f;font-weight:700;text-decoration:none">My Orders</a> or write to <a href="mailto:${DEFAULT_REPLY_TO}" style="color:#205e3f;font-weight:700;text-decoration:none">${DEFAULT_REPLY_TO}</a>.</p>
            <p style="margin:6px 0 0;color:#7a857e">Steadwell Solutions · <a href="${SHOP_URL}" style="color:#5d6861;text-decoration:underline">shop.steadwell.solutions</a> · <a href="${ACADEMY_URL}" style="color:#5d6861;text-decoration:underline">Steadwell Academy</a></p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function itemsTableHtml(items = []) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border-collapse:collapse">
    ${items.map((i) => `<tr>
      <td style="padding:10px 0;border-bottom:1px solid #e8ece6;font-size:14px;color:#18241d"><strong>${esc(i.name)}</strong>${i.quantity > 1 ? ` × ${i.quantity}` : ''}${i.note ? `<br><span style="font-size:12.5px;color:#5a655e">${esc(i.note)}</span>` : ''}</td>
      <td align="right" style="padding:10px 0;border-bottom:1px solid #e8ece6;font-size:14px;font-weight:700;color:#18241d;white-space:nowrap">${i.priceLabel ? esc(i.priceLabel) : usd((i.unitAmountCents || 0) * (i.quantity || 1))}</td>
    </tr>`).join('')}
  </table>`;
}

function totalsTableHtml({ subtotalCents, discountCents = 0, promoCode = '', shippingCents = 0, taxCents = 0, totalCents }) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:6px 0 16px;font-size:14px;color:#3d4941">
    <tr><td style="padding:4px 0">Subtotal</td><td align="right">${usd(subtotalCents)}</td></tr>
    ${discountCents ? `<tr><td style="padding:4px 0;color:#1d663c">Discount${promoCode ? ` (${esc(promoCode)})` : ''}</td><td align="right" style="color:#1d663c;font-weight:700">−${usd(discountCents)}</td></tr>` : ''}
    <tr><td style="padding:4px 0">Shipping</td><td align="right">${shippingCents ? usd(shippingCents) : 'Free'}</td></tr>
    <tr><td style="padding:4px 0">Sales tax</td><td align="right">${usd(taxCents)}</td></tr>
    <tr><td style="padding:10px 0 0;border-top:1.5px solid #18271e;font-size:16px;font-weight:700;color:#132118">Total</td><td align="right" style="padding:10px 0 0;border-top:1.5px solid #18271e;font-size:16px;font-weight:700;color:#132118">${usd(totalCents)}</td></tr>
  </table>`;
}

export const EMAIL_TEMPLATE_CATALOG = [
  {
    id: 'order_confirmation',
    name: 'Order Confirmation',
    trigger: 'Stripe checkout.session.completed (paid Steadwellian order)',
    audience: 'Customer',
    sampleData: {
      orderNumber: 'SW-2026-A4B9C210',
      customerName: 'Jordan Ellis',
      items: [
        { name: 'Steadwell Sight: Halo Edition', unitAmountCents: 49900, quantity: 1 },
        { name: 'Steadwell Sight Custom Lenses (Distance · Gold 1.61 · zFORT® Blue Light)', unitAmountCents: 9800, quantity: 1 },
        { name: 'Steadwell Access · Private Cloud (Monthly)', unitAmountCents: 699, quantity: 1, priceLabel: '$6.99/mo' },
      ],
      subtotalCents: 60399,
      discountCents: 0,
      shippingCents: 4900,
      taxCents: 4215,
      totalCents: 69514,
      shippingAddress: 'Jordan Ellis\n742 Evergreen Ave, Apt 4B\nAustin, TX 78701\nUS',
      hasSightLens: true,
      accessPlanLabel: 'Monthly · $6.99/mo',
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const subject = `Order confirmed — ${data.orderNumber} · Steadwell Solutions`;
      const callouts = [];
      if (data.hasSightLens) {
        callouts.push(`<div style="margin:14px 0;padding:13px 15px;border-radius:11px;background:#edf6ef;border:1px solid #cbe2d1;font-size:13.5px;color:#1b452d"><strong>One-package optical fulfillment:</strong> Steadwell’s optical agent is ordering and fitting your custom cut Halo lenses into your Steadwell Sight frame so everything ships together in one box.</div>`);
      }
      if (data.accessPlanLabel) {
        callouts.push(`<div style="margin:14px 0;padding:13px 15px;border-radius:11px;background:#eef6fa;border:1px solid #cde1ec;font-size:13.5px;color:#154257"><strong>Steadwell Access Private Cloud active:</strong> ${esc(data.accessPlanLabel)}. Cancel or switch billing anytime from your Stripe customer link.</div>`);
      }
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">Thank you for your order! We’ve received payment for <strong>${esc(data.orderNumber)}</strong> and queued your build for fulfillment.</p>
        ${itemsTableHtml(data.items)}
        ${totalsTableHtml(data)}
        ${callouts.join('')}
        ${data.shippingAddress ? `<div style="margin-top:16px;padding:13px 15px;border-radius:11px;background:#f6f8f5;border:1px solid #e3e8e2;font-size:13.5px"><strong style="display:block;margin-bottom:4px;color:#15241b">Shipping destination</strong><span style="white-space:pre-line;color:#4a554e">${esc(data.shippingAddress)}</span></div>` : ''}
      `;
      const html = layoutHtml({
        preheader: `We received your Steadwell order ${data.orderNumber}.`,
        eyebrow: 'Order Confirmed',
        heading: `Thank you, ${first}.`,
        bodyHtml,
        ctaLabel: 'Start at Steadwell Academy',
        ctaUrl: ACADEMY_URL,
        footerNote: `Order reference: ${data.orderNumber}. You will receive tracking details as soon as your package leaves Steadwell.`,
      });
      const text = [
        `Steadwell Solutions — Order Confirmed (${data.orderNumber})`,
        '',
        `Hi ${first},`,
        `Thank you for your order! Payment for ${data.orderNumber} is confirmed.`,
        '',
        'Items:',
        ...(data.items || []).map((i) => `  - ${i.name} (${i.priceLabel || usd((i.unitAmountCents || 0) * (i.quantity || 1))})`),
        '',
        `Subtotal: ${usd(data.subtotalCents)}`,
        data.discountCents ? `Discount: -${usd(data.discountCents)}` : '',
        `Shipping: ${data.shippingCents ? usd(data.shippingCents) : 'Free'}`,
        `Sales tax: ${usd(data.taxCents)}`,
        `Total: ${usd(data.totalCents)}`,
        data.hasSightLens ? '\nOne-package optical fulfillment: Your custom cut Halo lenses will be ordered, fitted into your Sight frame, and shipped together in one box.' : '',
        data.accessPlanLabel ? `\nSteadwell Access Private Cloud active: ${data.accessPlanLabel}.` : '',
        data.shippingAddress ? `\nShipping address:\n${data.shippingAddress}` : '',
        '',
        `Explore setup guides at Steadwell Academy: ${ACADEMY_URL}`,
      ].filter((line) => line !== '').join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'sight_lens_concierge',
    name: 'Sight Custom Cut Halo Lenses Queued',
    trigger: 'Paid order containing custom Steadwell Sight lenses (optical_lens_queued)',
    audience: 'Customer',
    sampleData: {
      orderNumber: 'SW-2026-A4B9C210',
      customerName: 'Jordan Ellis',
      usageLabel: 'Distance',
      packageLabel: 'Gold · 1.61 Index (25% thinner, scratch-resistant, AR & UV 400)',
      addonLabel: 'zFORT® Blue Light',
      prismIncluded: false,
      rxMode: 'send_later',
      lensTotalCents: 9800,
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const needsRx = data.rxMode === 'send_later';
      const subject = needsRx
        ? `Action needed: Reply with your prescription for Sight (${data.orderNumber})`
        : `Custom Halo lenses queued for your Steadwell Sight (${data.orderNumber})`;
      const rxBox = needsRx
        ? `<div style="margin:16px 0;padding:15px 16px;border-radius:12px;background:#fff8eb;border:1.5px solid #e6c47a;color:#543a0c;font-size:14px">
            <strong>Next step — send your prescription:</strong><br>
            You selected <em>Send later</em> at checkout. Simply <strong>reply to this email</strong> with a clear photo or PDF of your prescription (plus your pupillary distance / PD if not printed on the slip). As soon as we receive it, our optical agent places your lens order.
          </div>`
        : `<div style="margin:16px 0;padding:14px 16px;border-radius:12px;background:#edf6ef;border:1px solid #cbe2d1;color:#1b452d;font-size:14px">
            <strong>Prescription received securely:</strong> Your optical details are logged privately with Steadwell. Our autonomous optical agent is submitting your custom Brilliant Labs Cut Lens Halo order now—no separate checkout required.
          </div>`;
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">Your custom cut-to-frame optical lenses for <strong>Steadwell Sight: Halo Edition</strong> are queued under order <strong>${esc(data.orderNumber)}</strong>.</p>
        ${rxBox}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;background:#f6f8f5;border:1px solid #e2e7e0;border-radius:12px;padding:12px 15px;font-size:13.5px">
          <tr><td style="padding:5px 0;color:#59645d">Lens usage</td><td align="right" style="font-weight:700;color:#15241b">${esc(data.usageLabel)}</td></tr>
          <tr><td style="padding:5px 0;color:#59645d">Lens index &amp; coatings</td><td align="right" style="font-weight:700;color:#15241b">${esc(data.packageLabel)}</td></tr>
          <tr><td style="padding:5px 0;color:#59645d">Tint / add-on</td><td align="right" style="font-weight:700;color:#15241b">${esc(data.addonLabel)}</td></tr>
          ${data.prismIncluded ? `<tr><td style="padding:5px 0;color:#59645d">Prism correction</td><td align="right" style="font-weight:700;color:#15241b">Included (+$19)</td></tr>` : ''}
          <tr><td style="padding:7px 0 0;border-top:1px solid #e0e5df;color:#15241b;font-weight:700">Optical lenses total</td><td align="right" style="padding:7px 0 0;border-top:1px solid #e0e5df;font-weight:700;color:#205e3f">${usd(data.lensTotalCents)}</td></tr>
        </table>
        <p style="margin:14px 0 6px;font-weight:700;color:#142119">How single-package fulfillment works</p>
        <ol style="margin:0;padding-left:20px;color:#3d4941;font-size:14px;line-height:1.6">
          <li><strong>Precision edging:</strong> Our autonomous agent places your exact Halo cut-lens order with our certified optical lab.</li>
          <li><strong>Installation &amp; QA:</strong> Steadwell inspects optical clarity and installs your lenses into your Sight frame (~5–7 business days).</li>
          <li><strong>One box to your door:</strong> Your Sight arrives fitted and ready to wear in one consolidated shipment.</li>
        </ol>
      `;
      const html = layoutHtml({
        preheader: needsRx ? `Reply with your prescription so we can cut & install your Steadwell Sight lenses.` : `Your custom cut Halo lenses are queued to ship installed in one box.`,
        eyebrow: 'Optical Concierge',
        heading: needsRx ? 'Send your prescription to begin lens edging' : 'Your custom Halo lenses are in motion',
        bodyHtml,
        footerNote: 'For your privacy, raw prescription measurements are never echoed in plaintext email.',
      });
      const text = [
        `Steadwell Sight Optical Concierge — ${data.orderNumber}`,
        '',
        `Hi ${first},`,
        needsRx
          ? 'You selected "Send later" for your prescription. Reply directly to this email with a clear photo or PDF of your prescription (plus PD if not shown) so we can immediately order and fit your custom cut Halo lenses.'
          : 'Your prescription was securely logged. Steadwell’s autonomous optical agent is placing your custom Brilliant Labs Cut Lens Halo order now—no separate checkout needed.',
        '',
        `Usage: ${data.usageLabel}`,
        `Package: ${data.packageLabel}`,
        `Add-on: ${data.addonLabel}`,
        data.prismIncluded ? 'Prism correction: Included (+$19)' : '',
        `Optical total: ${usd(data.lensTotalCents)}`,
        '',
        'Single-package fulfillment: Once edged, Steadwell installs & inspects your lenses in your Sight frame (~5-7 business days) and ships everything together in one package.',
      ].filter((line) => line !== '').join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'access_welcome',
    name: 'Steadwell Access · Private Cloud Welcome',
    trigger: 'Steadwell Access subscription activated ($6.99/mo or $69.99/yr)',
    audience: 'Member',
    sampleData: {
      orderNumber: 'SW-2026-A4B9C210',
      customerName: 'Jordan Ellis',
      planLabel: 'Monthly · $6.99/mo',
      interval: 'month',
      priceCents: 699,
      billingPortalUrl: 'https://shop.steadwell.solutions',
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const subject = `Welcome to Steadwell Access · Private Cloud (${data.planLabel})`;
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">Your <strong>Steadwell Access</strong> encrypted private cloud subscription is now active.</p>
        <div style="margin:14px 0;padding:14px 16px;border-radius:12px;background:#eef6fa;border:1px solid #cde1ec;font-size:14px;color:#143d52">
          <strong>Active plan:</strong> ${esc(data.planLabel)}<br>
          <strong>Order reference:</strong> ${esc(data.orderNumber)}<br>
          <strong>Billing control:</strong> Switch between Monthly ($6.99/mo) &amp; Yearly ($69.99/yr) or cancel anytime.
        </div>
        <p style="margin:14px 0 6px;font-weight:700;color:#142119">What’s included in your private cloud</p>
        <ul style="margin:0;padding-left:20px;font-size:14px;line-height:1.62;color:#3b4740">
          <li><strong>Private CoRA voice &amp; reasoning:</strong> Run directly from Steadwell Sight, Sound Pocket, TH-01, or mobile without a dedicated local desktop.</li>
          <li><strong>Encrypted Trellis memory sync:</strong> Keep conversations, reminders, and context synced privately across your Steadwell devices.</li>
          <li><strong>Zero ad tracking or model resale:</strong> Your private workspace belongs solely to you.</li>
        </ul>
      `;
      const html = layoutHtml({
        preheader: `Your Steadwell Access Private Cloud (${data.planLabel}) is active.`,
        eyebrow: 'Steadwell Access',
        heading: 'Your private cloud brain is ready.',
        bodyHtml,
        ctaLabel: 'Open Steadwell Setup Guide',
        ctaUrl: ACADEMY_URL,
        footerNote: `Need to manage or cancel your ${data.planLabel} subscription? Reply anytime or use your Stripe billing receipt link.`,
      });
      const text = [
        `Welcome to Steadwell Access · Private Cloud`,
        '',
        `Hi ${first},`,
        `Your Steadwell Access subscription (${data.planLabel}) is active under ${data.orderNumber}.`,
        '',
        'Included:',
        '- Private CoRA voice & reasoning for Sight, Sound Pocket, TH-01 & mobile',
        '- Encrypted Trellis memory sync across your devices',
        '- Switch plans ($6.99/mo or $69.99/yr) or cancel anytime',
        '',
        `Get started: ${ACADEMY_URL}`,
      ].join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'shipment_tracking',
    name: 'Order Shipped & Tracking',
    trigger: 'Admin marks order fulfillment_status = shipped with tracking #',
    audience: 'Customer',
    sampleData: {
      orderNumber: 'SW-2026-A4B9C210',
      customerName: 'Jordan Ellis',
      carrier: 'UPS',
      trackingNumber: '1Z999AA10123456784',
      trackingUrl: 'https://www.ups.com/track?tracknum=1Z999AA10123456784',
      items: [
        { name: 'Steadwell Sight: Halo Edition', note: 'Custom Cut Halo Lenses pre-installed & QA verified' },
        { name: 'Steadwell Sound Pocket — Screenless Edition' },
      ],
      shippingAddress: 'Jordan Ellis\n742 Evergreen Ave, Apt 4B\nAustin, TX 78701\nUS',
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const subject = `Your Steadwell order ${data.orderNumber} is on the way`;
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">Good news — your Steadwell package for order <strong>${esc(data.orderNumber)}</strong> has shipped!</p>
        <div style="margin:14px 0;padding:15px 16px;border-radius:12px;background:#f4f8f4;border:1px solid #d5e3d7;font-size:14px">
          <div style="color:#58635c;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em">Carrier &amp; Tracking</div>
          <div style="margin-top:4px;font-size:16px;font-weight:700;color:#14241a">${esc(data.carrier || 'Carrier')} · <span style="font-family:ui-monospace,Menlo,monospace">${esc(data.trackingNumber || 'Pending')}</span></div>
        </div>
        <p style="margin:16px 0 6px;font-weight:700;color:#142119">Inside your package</p>
        <ul style="margin:0 0 14px;padding-left:20px;font-size:14px;line-height:1.6;color:#3b4740">
          ${(data.items || []).map((i) => `<li><strong>${esc(i.name)}</strong>${i.note ? ` — ${esc(i.note)}` : ''}</li>`).join('')}
        </ul>
        ${data.shippingAddress ? `<p style="margin:0;font-size:13.5px;color:#556058"><strong>Delivering to:</strong><br><span style="white-space:pre-line">${esc(data.shippingAddress)}</span></p>` : ''}
      `;
      const html = layoutHtml({
        preheader: `Tracking ${data.trackingNumber} (${data.carrier}) for order ${data.orderNumber}.`,
        eyebrow: 'Shipped',
        heading: 'Your Steadwell package has shipped.',
        bodyHtml,
        ctaLabel: data.trackingUrl ? 'Track your package' : '',
        ctaUrl: data.trackingUrl || '',
        footerNote: `Need help pairing your hardware when it arrives? Visit Steadwell Academy at ${ACADEMY_URL}.`,
      });
      const text = [
        `Steadwell Solutions — Your Order Has Shipped (${data.orderNumber})`,
        '',
        `Hi ${first},`,
        `Your package is on the way via ${data.carrier || 'carrier'}.`,
        `Tracking number: ${data.trackingNumber || 'Pending'}`,
        data.trackingUrl ? `Track package: ${data.trackingUrl}` : '',
        '',
        'Inside your package:',
        ...(data.items || []).map((i) => `  - ${i.name}${i.note ? ` (${i.note})` : ''}`),
        data.shippingAddress ? `\nDelivering to:\n${data.shippingAddress}` : '',
      ].filter(Boolean).join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'robotics_deposit_confirmation',
    name: 'Roboto 01 (RP1 / RP1 Pro) Slot Deposit',
    trigger: 'Paid Robotics Stripe Checkout (deposit or turnkey full order)',
    audience: 'Customer / Lab',
    sampleData: {
      orderNumber: 'SW-2026-R01P7712',
      customerName: 'Dr. Maya Lin',
      platformName: 'Roboto 01 · RP1 Pro',
      configSummary: '1 unit · 30+12 DoF · Pearl/Forest "CSAIL-01" · 2-DoF OLED Screen Head · 5-Finger RP Hands',
      paymentPlan: 'deposit',
      paidTodayCents: 250000,
      configuredTotalCents: 5500000,
      balanceDueCents: 5250000,
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const isDeposit = data.paymentPlan === 'deposit';
      const subject = isDeposit
        ? `Q1 2027 Build Slot Reserved — ${data.platformName} (${data.orderNumber})`
        : `Turnkey Order Confirmed — ${data.platformName} (${data.orderNumber})`;
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">${isDeposit ? 'Your refundable Q1 2027 production slot deposit is confirmed and credited 100% toward your turnkey build.' : 'Your full turnkey Roboto 01 order is confirmed and assigned to priority production.'}</p>
        <div style="margin:14px 0;padding:15px 16px;border-radius:12px;background:#f4f7f4;border:1px solid #dce4dd;font-size:13.5px;line-height:1.55">
          <strong style="font-size:15px;color:#132118">${esc(data.platformName)}</strong><br>
          <span style="color:#4b564f">${esc(data.configSummary)}</span>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid #dfe5df">
            <div>Paid today: <strong>${usd(data.paidTodayCents)}</strong></div>
            <div>Configured turnkey total: <strong>${usd(data.configuredTotalCents)}</strong></div>
            ${data.balanceDueCents > 0 ? `<div>Remaining balance (due prior to US dispatch): <strong>${usd(data.balanceDueCents)}</strong></div>` : ''}
          </div>
        </div>
        <p style="margin:14px 0 6px;font-weight:700;color:#142119">Production &amp; US delivery milestones</p>
        <ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.6;color:#3c4740">
          <li><strong>Open-CAD &amp; livery lock:</strong> Our robotics engineer confirms your shell colorway, chest callsign, and RP1 / RP1 Pro fleet split before production lock.</li>
          <li><strong>Factory build window:</strong> First single-unit builds complete Q1 2027; multi-unit fleets follow +4–6 weeks.</li>
          <li><strong>48-hour Steadwell US burn-in:</strong> US customs &amp; battery hazmat cleared, ROMOMO joints calibrated, Party OS + CoRA / Keystone verified.</li>
          <li><strong>Consolidated crated delivery:</strong> Shipped crated to your US facility with a live commissioning call.</li>
        </ol>
      `;
      const html = layoutHtml({
        preheader: `${data.platformName} (${data.orderNumber}) — ${usd(data.paidTodayCents)} confirmed.`,
        eyebrow: 'Steadwell Robotics',
        heading: isDeposit ? 'Your Q1 2027 build slot is reserved.' : 'Your turnkey Roboto 01 build is confirmed.',
        bodyHtml,
        footerNote: `Reference ${data.orderNumber}. Full open-source STEP/CAD, schematics & Party OS images are included with delivery.`,
      });
      const text = [
        `Steadwell Robotics — ${isDeposit ? 'Build Slot Reserved' : 'Turnkey Order Confirmed'} (${data.orderNumber})`,
        '',
        `Hi ${first},`,
        `${data.platformName}: ${data.configSummary}`,
        `Paid today: ${usd(data.paidTodayCents)}`,
        `Turnkey total: ${usd(data.configuredTotalCents)}`,
        data.balanceDueCents > 0 ? `Remaining balance prior to dispatch: ${usd(data.balanceDueCents)}` : '',
        '',
        'Next: Our robotics team will reach out to finalize your open-CAD livery, mission profile, and target delivery window.',
      ].filter(Boolean).join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'robotics_po_quote',
    name: 'Formal Institutional PO / Wire Quotation',
    trigger: 'POST /api/robotics/inquiry (University / Enterprise PO request)',
    audience: 'Procurement / Lab Lead',
    sampleData: {
      orderNumber: 'SW-RP-2026-K9M412',
      customerName: 'Dr. Maya Lin',
      organization: 'MIT Embodied AI Lab',
      targetDate: 'ICRA May 2027',
      configSummary: '3 units (2× RP1 + 1× RP1 Pro) · −6% mixed fleet tier · Consolidated crated US freight',
      configuredTotalCents: 13630000,
      depositTotalCents: 750000,
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const subject = `Formal Quotation ${data.orderNumber} — Roboto 01 Fleet · Steadwell Robotics`;
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <p style="margin:0 0 14px">Thank you for requesting a formal institutional quotation for <strong>${esc(data.organization || 'your team')}</strong>. Reference <strong>${esc(data.orderNumber)}</strong> has been logged with Steadwell Robotics.</p>
        <div style="margin:14px 0;padding:15px 16px;border-radius:12px;background:#f4f7f4;border:1px solid #dce4dd;font-size:14px;line-height:1.58">
          <div><strong>Configuration:</strong> ${esc(data.configSummary)}</div>
          ${data.targetDate ? `<div><strong>Target delivery window:</strong> ${esc(data.targetDate)}</div>` : ''}
          <div style="margin-top:8px"><strong>Turnkey quotation total:</strong> ${usd(data.configuredTotalCents)}</div>
          <div><strong>Optional Q1 2027 build slot deposit:</strong> ${usd(data.depositTotalCents)} ($2,500/unit, credited 100%)</div>
        </div>
        <p style="margin:12px 0 0;font-size:14px">Reply to this email with your university/enterprise W-9 request, tax-exemption certificate, or PO submission instructions and our engineering lead will issue your signed PDF quote and wire/ACH instructions.</p>
      `;
      const html = layoutHtml({
        preheader: `Formal Steadwell Robotics quotation ${data.orderNumber} (${usd(data.configuredTotalCents)}).`,
        eyebrow: 'Institutional Quote',
        heading: `Formal Quotation · ${data.orderNumber}`,
        bodyHtml,
        footerNote: 'Includes US customs entry, battery hazmat clearance, consolidated crated freight, and 48-hour Steadwell joint burn-in.',
      });
      const text = [
        `Steadwell Robotics — Formal Institutional Quotation (${data.orderNumber})`,
        '',
        `Hi ${first},`,
        `Organization: ${data.organization || '—'}`,
        `Configuration: ${data.configSummary}`,
        data.targetDate ? `Target delivery window: ${data.targetDate}` : '',
        `Turnkey total: ${usd(data.configuredTotalCents)}`,
        `Optional Q1 2027 build slot deposit: ${usd(data.depositTotalCents)} ($2,500/unit)`,
        '',
        'Reply to this email with PO or tax-exemption details to finalize your signed PDF quote and wire/ACH schedule.',
      ].filter(Boolean).join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'order_message',
    name: 'Order Update / Member Message',
    trigger: 'Admin sends a threaded order or shipping message from /admin',
    audience: 'Customer',
    sampleData: {
      orderNumber: 'SW-2026-A4B9C210',
      customerName: 'Jordan Ellis',
      topicLabel: 'Shipping & address',
      subjectLine: 'Please confirm your updated delivery apartment #',
      messageBody: 'Hi Jordan — before we dispatch your Steadwell Sight + Sound Pocket box, please confirm Apt 4B is still the best drop-off address. You can reply right inside your private HeartBadge order thread so everything stays organized.',
      loopLabel: 'Awaiting your reply',
      shippingAddress: 'Jordan Ellis\n742 Evergreen Ave, Apt 4B\nAustin, TX 78701\nUS',
      trackingCarrier: '',
      trackingNumber: '',
      trackingUrl: '',
      portalUrl: ORDERS_PORTAL_URL,
    },
    render(data) {
      const first = (data.customerName || 'there').split(' ')[0];
      const topic = data.topicLabel || 'Order update';
      const subject = data.subjectLine
        ? `${data.subjectLine} — ${data.orderNumber}`
        : `Message about your Steadwell order ${data.orderNumber} (${topic})`;
      const safeMsgHtml = esc(data.messageBody || '').replace(/\n/g, '<br>');
      const trackingBlock = data.trackingNumber
        ? `<div style="margin:14px 0;padding:13px 15px;border-radius:11px;background:#f4f8f4;border:1px solid #d5e3d7;font-size:13.5px"><strong>Tracking:</strong> ${esc(data.trackingCarrier || 'Carrier')} · <span style="font-family:ui-monospace,Menlo,monospace">${esc(data.trackingNumber)}</span>${data.trackingUrl ? ` · <a href="${esc(data.trackingUrl)}" style="color:#205e3f;font-weight:700">Track package ↗</a>` : ''}</div>`
        : '';
      const addrBlock = data.shippingAddress
        ? `<div style="margin:14px 0;padding:13px 15px;border-radius:11px;background:#f6f8f5;border:1px solid #e3e8e2;font-size:13.5px"><strong style="display:block;margin-bottom:4px;color:#15241b">Current shipping address</strong><span style="white-space:pre-line;color:#4a554e">${esc(data.shippingAddress)}</span></div>`
        : '';
      const bodyHtml = `
        <p style="margin:0 0 12px">Hi ${esc(first)},</p>
        <div style="margin:0 0 12px"><span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#e8f4ec;color:#205e3f;font-size:12px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase">${esc(topic)}</span>${data.loopLabel ? ` <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#fff3dc;color:#9a5400;font-size:12px;font-weight:700;margin-left:4px">${esc(data.loopLabel)}</span>` : ''}</div>
        <div style="margin:12px 0 16px;padding:15px 16px;border-radius:12px;background:#fafbf9;border:1px solid #e2e7e0;font-size:14.5px;line-height:1.6;color:#1d2821">${safeMsgHtml}</div>
        ${trackingBlock}
        ${addrBlock}
        <p style="margin:12px 0 0;font-size:13.5px;color:#4f5a53">Reply directly inside your private <strong>My Orders</strong> thread with your HeartBadge so your conversation, shipping details, and optical Rx stay organized together.</p>
      `;
      const portalUrl = data.portalUrl || ORDERS_PORTAL_URL;
      const html = layoutHtml({
        preheader: (data.subjectLine || data.messageBody || `New message on ${data.orderNumber}`).slice(0, 120),
        eyebrow: topic,
        heading: `Order ${data.orderNumber}`,
        bodyHtml,
        ctaLabel: 'View & reply in My Orders',
        ctaUrl: portalUrl,
        footerNote: `Do not reply directly to ${DEFAULT_FROM_EMAIL}. All order messages are stored privately on your HeartBadge thread at ${portalUrl}.`,
      });
      const text = [
        `Steadwell Solutions — Message on Order ${data.orderNumber}`,
        `Topic: ${topic}${data.loopLabel ? ` · ${data.loopLabel}` : ''}`,
        '',
        `Hi ${first},`,
        '',
        data.messageBody || '',
        data.trackingNumber ? `\nTracking: ${data.trackingCarrier || 'Carrier'} ${data.trackingNumber}${data.trackingUrl ? ` (${data.trackingUrl})` : ''}` : '',
        data.shippingAddress ? `\nCurrent shipping address:\n${data.shippingAddress}` : '',
        '',
        `View & reply privately with HeartBadge: ${portalUrl}`,
        `(Sent from ${DEFAULT_FROM_EMAIL}.)`,
      ].filter(Boolean).join('\n');
      return { subject, html, text };
    },
  },
  {
    id: 'sales_onboarding',
    name: 'Steadwellian Sales & Partner Onboarding',
    trigger: 'Manual outreach / sales team onboarding',
    audience: 'Sales Partners / HeartBadge Members',
    sampleData: {
      firstName: 'there',
      promoEndsLabel: 'December 31, 2026 (11:59 PM ET)',
      heartbadgeUrl: 'https://heartbadge.com',
      shopUrl: SHOP_URL,
      startUrl: `${SHOP_URL}/start/`,
      dashboardUrl: `${SHOP_URL}/ambassador/`,
    },
    render(data) {
      const greeting = data.firstName && data.firstName !== 'there' ? `Hi ${data.firstName},` : 'Hi there,';
      const subject = 'Earn 25% on Steadwellian gear, 20% on Workstations & 10% on Robotics — start today';
      const bodyHtml = `
        <p style="margin:0 0 12px">${esc(greeting)}</p>
        <p style="margin:0 0 14px">We’re opening up our <strong>Steadwellian Sales &amp; Partner Program</strong> with a unique opportunity to earn real commission while bringing local-first AI hardware, workstations, and robotics to your network.</p>
        <div style="margin:16px 0;padding:16px;border-radius:12px;background:#eef6ef;border:1px solid #cce2cf">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding:0 10px 10px 0;vertical-align:top;width:34%">
                <div style="font-size:26px;font-weight:800;letter-spacing:-0.04em;color:#14281d;line-height:1.1">25%</div>
                <div style="margin-top:4px;font-size:12.5px;line-height:1.45;color:#2c4635"><strong>Retail &amp; Access</strong><br>CoRA TH-01, Sound Pocket, accessories &amp; Access (first 12 mos). Through ${esc(data.promoEndsLabel)}.</div>
              </td>
              <td style="padding:0 10px 10px 10px;vertical-align:top;width:33%;border-left:1px solid #cfe1d1">
                <div style="font-size:26px;font-weight:800;letter-spacing:-0.04em;color:#14281d;line-height:1.1">20%</div>
                <div style="margin-top:4px;font-size:12.5px;line-height:1.45;color:#2c4635"><strong>Workshop &amp; Studio</strong><br>VITA Edge, VITA Studio &amp; Foundry GX1 workstations.</div>
              </td>
              <td style="padding:0 0 10px 10px;vertical-align:top;width:33%;border-left:1px solid #cfe1d1">
                <div style="font-size:26px;font-weight:800;letter-spacing:-0.04em;color:#14281d;line-height:1.1">10%</div>
                <div style="margin-top:4px;font-size:12.5px;line-height:1.45;color:#2c4635"><strong>All Steadwell Robotics</strong><br>Live on RP1 &amp; RP1 Pro deposits ($2,500) &amp; full turnkey orders ($45k–$55k).</div>
              </td>
            </tr>
          </table>
        </div>
        <p style="margin:18px 0 8px;font-weight:700;color:#132118;font-size:15.5px">Getting started takes 2 minutes</p>
        <ol style="margin:0 0 16px;padding-left:20px;font-size:14.5px;line-height:1.65;color:#333f37">
          <li><strong>Sign up at <a href="${esc(data.heartbadgeUrl)}" style="color:#205e3f;font-weight:700;text-decoration:none">heartbadge.com</a></strong> and claim your free HeartBadge &amp; unique username (e.g. <span style="font-family:ui-monospace,Menlo,monospace">@yourname</span>).</li>
          <li><strong>Complete onboarding at <a href="${esc(data.startUrl)}" style="color:#205e3f;font-weight:700;text-decoration:none">${esc(data.startUrl)}</a></strong> to record your Ambassador Agreement receipt.</li>
          <li><strong>Start earning right away</strong> — buyers enter <span style="font-family:ui-monospace,Menlo,monospace">@yourname</span> at checkout or visit your personal vanity link: <span style="font-family:ui-monospace,Menlo,monospace">${esc(data.shopUrl)}/yourname</span>.</li>
        </ol>
        <div style="margin:14px 0;padding:13px 15px;border-radius:11px;background:#f7f9f6;border:1px solid #e1e6df;font-size:13.5px;line-height:1.55;color:#47524b">
          <strong>Fast tracking &amp; HeartBadge Draw payouts:</strong> Track attributed sales, generate your QR code, and monitor settlements at <a href="${esc(data.dashboardUrl)}" style="color:#205e3f;font-weight:700;text-decoration:none">${esc(data.dashboardUrl)}</a>. Approved commissions credit directly into your <strong>HeartBadge Draw</strong> balance.
        </div>
        <p style="margin:14px 0 0;font-size:13px;line-height:1.55;color:#5c665f"><strong>Program notes:</strong> Commissions apply to qualifying full-price orders only. Steadwell Sight (frames &amp; custom lenses), promo-discounted orders, self-referrals, tax, shipping, and recruitment are excluded. Please disclose your commission relationship when sharing. Refunded or disputed orders are subject to commission reversal.</p>
      `;
      const html = layoutHtml({
        preheader: 'Earn 25% on retail Steadwellian gear & Access, 20% on Workshop & Studio workstations, and 10% on Steadwell Robotics.',
        eyebrow: 'Sales Partner Program',
        heading: 'Bring Steadwell to your network — earn up to 25%.',
        bodyHtml,
        ctaLabel: 'Start Ambassador Onboarding',
        ctaUrl: data.startUrl,
        footerNote: `Already have a HeartBadge? Open ${data.dashboardUrl} to grab your vanity share link, QR code, and track commissions.`,
      });
      const text = [
        'Steadwell Solutions — Sales & Partner Program',
        '',
        greeting,
        '',
        'We are opening up our Steadwellian Sales & Partner Program with a unique opportunity to earn real commission while bringing local-first AI hardware and robotics to your network.',
        '',
        'COMMISSION RATES (Schedule commissions-2026-12-v1)',
        `• 25% on Retail Hardware & Access — CoRA TH-01, Sound Pocket, accessories, and Steadwell Access (first 12 mos). Through ${data.promoEndsLabel}.`,
        '• 20% on Workshop & Studio Workstations — VITA Edge ($2,499), VITA Studio ($4,199), and Foundry GX1 ($4,299).',
        '• 10% on all Steadwell Robotics orders — live today on RP1 & RP1 Pro ($2,500 deposits and full turnkey orders).',
        '',
        'GETTING STARTED IS EASY',
        `1. Sign up for HeartBadge at ${data.heartbadgeUrl} and claim your username (e.g. @yourname).`,
        `2. Complete onboarding & record your Ambassador receipt at ${data.startUrl}`,
        `3. Share your personal vanity link (${data.shopUrl}/yourname) or have buyers enter @yourname at checkout.`,
        '',
        `Open your Ambassador Dashboard (${data.dashboardUrl}) for your QR code, calculator, and HeartBadge Draw tracking.`,
        '',
        'Program notes: Full-price qualifying orders only. Steadwell Sight (frames & custom lenses), promo-discounted orders, self-referrals, tax, shipping, and recruitment are excluded. Please disclose your commission relationship when sharing. Refunded or disputed orders are subject to reversal.',
        '',
        '— Steadwell Solutions',
      ].join('\n');
      return { subject, html, text };
    },
  },
];

const TEMPLATE_MAP = Object.fromEntries(EMAIL_TEMPLATE_CATALOG.map((t) => [t.id, t]));

export function renderEmailTemplate(templateId, data = null) {
  const tpl = TEMPLATE_MAP[templateId];
  if (!tpl) {
    throw new Error(`Unknown email template: ${templateId}`);
  }
  const merged = { ...tpl.sampleData, ...(data || {}) };
  const rendered = tpl.render(merged);
  return {
    id: tpl.id,
    name: tpl.name,
    trigger: tpl.trigger,
    audience: tpl.audience,
    ...rendered,
  };
}

export function listEmailTemplatePreviews() {
  return EMAIL_TEMPLATE_CATALOG.map((t) => renderEmailTemplate(t.id, t.sampleData));
}

export function resolveEmailProviderStatus(env) {
  const fromEmail = (typeof env?.EMAIL_FROM === 'string' && env.EMAIL_FROM.trim()) || DEFAULT_FROM_EMAIL;
  const fromName = (typeof env?.EMAIL_FROM_NAME === 'string' && env.EMAIL_FROM_NAME.trim()) || DEFAULT_FROM_NAME;
  const replyTo = (typeof env?.EMAIL_REPLY_TO === 'string' && env.EMAIL_REPLY_TO.trim()) || DEFAULT_REPLY_TO;
  if (env?.EMAIL && typeof env.EMAIL.send === 'function') {
    return { configured: true, provider: 'cloudflare_email_sending', fromEmail, fromName, replyTo };
  }
  if (typeof env?.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim()) {
    return { configured: true, provider: 'resend', fromEmail, fromName, replyTo };
  }
  return { configured: false, provider: 'none', fromEmail, fromName, replyTo };
}

export async function sendSteadwellEmail({ env, to, templateId, data, fetchImpl = fetch }) {
  const recipient = typeof to === 'string' ? to.trim() : '';
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error('Valid recipient email address is required.');
  }
  const rendered = renderEmailTemplate(templateId, data);
  const status = resolveEmailProviderStatus(env);

  if (status.provider === 'cloudflare_email_sending') {
    const result = await env.EMAIL.send({
      to: recipient,
      from: { email: status.fromEmail, name: status.fromName },
      replyTo: status.replyTo,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    return { sent: true, provider: 'cloudflare_email_sending', messageId: result?.messageId || null, subject: rendered.subject };
  }

  if (status.provider === 'resend') {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${status.fromName} <${status.fromEmail}>`,
        to: [recipient],
        reply_to: status.replyTo,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.message || `Resend request failed (${res.status}).`);
    }
    return { sent: true, provider: 'resend', messageId: json?.id || null, subject: rendered.subject };
  }

  return {
    sent: false,
    provider: 'none',
    subject: rendered.subject,
    reason: 'No email provider configured yet. Bind Cloudflare Email Sending (env.EMAIL) or add RESEND_API_KEY.',
  };
}
