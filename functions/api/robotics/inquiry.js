import { resolveRoboticsOrderFromBuild } from '../../_lib/catalog.mjs';
import { logOrderEvent, upsertCustomerForOrder } from '../../_lib/crm.mjs';
import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';
import { resolveTrainingSelection } from '../../_lib/training.mjs';
import { sanitizeShippingAddress } from '../../_lib/trellis-thread.mjs';
import { clean as cleanRobot } from '../../../dist/robot-model.mjs';

function makeQuoteNumber() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const code = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const year = new Date().getUTCFullYear();
  return `SW-RP-${year}-${code}`;
}

export async function handleCreateRoboticsInquiry({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return Response.json({ error: 'Enter a valid work or university email address.' }, { status: 400 });
  }
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (!name) {
    return Response.json({ error: 'Enter your name or organization.' }, { status: 400 });
  }
  const organization = typeof body?.organization === 'string' ? body.organization.trim().slice(0, 140) : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
  const targetDate = typeof body?.targetDate === 'string' ? body.targetDate.trim().slice(0, 80) : '';
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  const shippingAddr = body?.shippingAddress ? sanitizeShippingAddress(body.shippingAddress) : null;
  const shippingName = typeof body?.shippingName === 'string' && body.shippingName.trim()
    ? body.shippingName.trim().slice(0, 120)
    : name;

  let trainingPackage = null;
  const requestedTraining = body?.robotBuild ? (cleanRobot(body.robotBuild)?.training || null) : null;
  if (requestedTraining) {
    let selection;
    try {
      selection = await resolveTrainingSelection(env?.DB || null, requestedTraining);
    } catch {
      return Response.json(
        { error: 'Steadwell Academy training availability is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }
    if (!selection.ok) {
      return Response.json(
        {
          error: selection.reason === 'sold_out'
            ? `Sorry — ${selection.package?.name || 'that'} training seats are currently sold out.`
            : 'The selected Steadwell Academy training package is not available. Choose another package or remove it.',
          code: selection.reason === 'sold_out' ? 'training_sold_out' : null,
        },
        { status: selection.reason === 'sold_out' ? 409 : 400 }
      );
    }
    trainingPackage = selection.package;
  }

  let resolved;
  try {
    resolved = resolveRoboticsOrderFromBuild(body?.robotBuild, 'full', 'live', null, { trainingPackage });
  } catch (err) {
    return Response.json({ error: err.message || 'Invalid robot configuration.' }, { status: 400 });
  }

  const orderId = crypto.randomUUID();
  const orderNumber = makeQuoteNumber();
  const contactDisplay = [name, organization].filter(Boolean).join(' · ');
  const combinedNote = [
    resolved.purposeNote,
    targetDate ? `Target schedule: ${targetDate}` : '',
    notes,
  ].filter(Boolean).join(' | ').slice(0, 600);

  const hb = await readHeartBadgeSession(request, env, { liveCheck: false }).catch(() => ({ connected: false, session: null }));
  const buildPayload = {
    ...resolved.build,
    ...(hb.connected && hb.session?.memberRef
      ? {
          heartbadge: {
            memberRef: hb.session.memberRef,
            handle: hb.session.handle || hb.session.displayId || null,
            displayId: hb.session.displayId || null,
          },
        }
      : {}),
    procurement: {
      type: 'po_wire_invoice',
      name,
      organization,
      email,
      phone,
      targetDate,
      notes,
    },
  };

  let persisted = false;
  if (env?.DB) {
    await env.DB.prepare(
      `INSERT INTO orders (
        id, order_number, status, stripe_mode, customer_email, customer_name, customer_phone,
        shipping_name, shipping_address_json, shipping_country,
        build_json, items_json, later_items_json, purpose, purpose_note, currency,
        subtotal_cents, discount_cents, promo_code, promo_codes_json,
        shipping_cents, tax_cents, total_cents, free_shipping_applied
      ) VALUES (?, ?, 'po_requested', 'invoice', ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'usd', ?, ?, NULL, '[]', 0, 0, ?, 1)`
    )
      .bind(
        orderId,
        orderNumber,
        email,
        contactDisplay,
        phone || null,
        shippingName || null,
        shippingAddr ? JSON.stringify(shippingAddr) : null,
        shippingAddr?.country || 'US',
        JSON.stringify(buildPayload),
        JSON.stringify(resolved.items.map(({ key, sku, name: itemName, category, unitAmountCents, quantity }) => ({
          key,
          sku,
          name: itemName,
          category: 'PO / Wire Quotation',
          unitAmountCents,
          finalUnitAmountCents: unitAmountCents,
          discountCents: 0,
          quantity,
          shippable: true,
        }))),
        resolved.purpose,
        combinedNote,
        resolved.configuredTotalCents,
        resolved.build.fleetDiscountCents || 0,
        resolved.configuredTotalCents
      )
      .run();

    if (hb.connected && hb.session?.memberRef) {
      await env.DB.prepare(`UPDATE orders SET heartbadge_member_ref = ?, heartbadge_handle = ? WHERE id = ?`)
        .bind(hb.session.memberRef, hb.session.handle || hb.session.displayId || null, orderId)
        .run()
        .catch(() => {});
    }

    await upsertCustomerForOrder(env.DB, {
      orderId,
      email,
      name: contactDisplay,
      phone: phone || null,
      shippingCountry: 'US',
    });

    await logOrderEvent(env.DB, {
      orderId,
      actor: 'customer',
      eventType: 'robotics_po_requested',
      summary: `PO / Wire quotation requested for ${resolved.items[0].name}`,
      data: {
        organization,
        targetDate,
        configuredTotalCents: resolved.configuredTotalCents,
        depositTotalCents: resolved.build.depositTotalCents,
      },
    });
    persisted = true;
  }

  console.log(JSON.stringify({
    event: 'robotics_po_requested',
    orderId,
    orderNumber,
    persisted,
    configuredTotalCents: resolved.configuredTotalCents,
  }));

  return Response.json(
    {
      ok: true,
      persisted,
      orderId,
      orderNumber,
      configuredTotalCents: resolved.configuredTotalCents,
      depositTotalCents: resolved.build.depositTotalCents,
      itemName: resolved.items[0].name,
      targetDate: targetDate || 'Q1 2027 standard queue',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export function onRequestPost(context) {
  return handleCreateRoboticsInquiry(context);
}
