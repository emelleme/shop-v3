import {
  CAMPAIGN_SNAPSHOT,
  EXTERNAL_CROWDFUNDING_LISTING,
  PURISM_CAMPAIGN_URL,
} from '../../../dist/private-model.mjs';
import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';

const CAMPAIGN_ID = 'hearts-for-freedom';
const LEGACY_CAMPAIGN_IDS = ['hearts-for-freedom', '100-hearts-for-freedom'];
const VALID_STATUSES = new Set(['pledged_intent', 'ordered_on_purism']);

function makePledgeId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'fh_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanHandle(raw) {
  const s = String(raw || '').trim().replace(/^@+/, '').replace(/[^\w.-]/g, '').slice(0, 48);
  return s || null;
}

function cleanEmail(raw) {
  const s = String(raw || '').trim().toLowerCase().slice(0, 120);
  if (!s) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '__invalid__';
}

async function readCampaignSummary(db) {
  const base = {
    campaignId: CAMPAIGN_ID,
    goalOrders: CAMPAIGN_SNAPSHOT.communityGoalOrders,
    supportersCount: 0,
    totalUnitsPledged: 0,
    orderedOnPurismCount: 0,
    orderedOnPurismUnits: 0,
    progressPct: 0,
  };
  if (!db) return base;
  try {
    const row = await db
      .prepare(
        `SELECT
           COUNT(*) AS supporters_count,
           COALESCE(SUM(units), 0) AS total_units,
           COALESCE(SUM(CASE WHEN pledge_status = 'ordered_on_purism' THEN 1 ELSE 0 END), 0) AS ordered_count,
           COALESCE(SUM(CASE WHEN pledge_status = 'ordered_on_purism' THEN units ELSE 0 END), 0) AS ordered_units
         FROM freedom_pledges
         WHERE campaign_id IN (?, ?)`
      )
      .bind(LEGACY_CAMPAIGN_IDS[0], LEGACY_CAMPAIGN_IDS[1])
      .first();
    const supportersCount = Number(row?.supporters_count || 0);
    const totalUnitsPledged = Number(row?.total_units || 0);
    const orderedOnPurismCount = Number(row?.ordered_count || 0);
    const orderedOnPurismUnits = Number(row?.ordered_units || 0);
    const progressPct = Math.min(
      100,
      Math.round((totalUnitsPledged / CAMPAIGN_SNAPSHOT.communityGoalOrders) * 100)
    );
    return {
      ...base,
      supportersCount,
      totalUnitsPledged,
      orderedOnPurismCount,
      orderedOnPurismUnits,
      progressPct,
    };
  } catch {
    return base;
  }
}

export async function handleGetFreedomPledge({ env }) {
  const community = await readCampaignSummary(env?.DB);
  return Response.json(
    {
      ok: true,
      community,
      purismSnapshot: CAMPAIGN_SNAPSHOT,
      listing: EXTERNAL_CROWDFUNDING_LISTING,
      nonCustodial: true,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function handleCreateFreedomPledge({ request, env }) {
  if (!env?.DB) {
    return Response.json({ error: 'Supporter registry is temporarily unavailable.' }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (body?.purismAcknowledged !== true) {
    return Response.json(
      {
        error:
          'Please confirm that crowdfunding contributions happen directly on puri.sm, are non-refundable, and delivery is not guaranteed.',
      },
      { status: 400 }
    );
  }

  const session = await readHeartBadgeSession(request, env).catch(() => null);
  const memberRef = session?.memberRef || null;
  const handle = cleanHandle(body?.handle || session?.handle || session?.displayId);
  const displayName = String(body?.displayName || '').trim().slice(0, 80) || null;
  const email = cleanEmail(body?.email);
  if (email === '__invalid__') {
    return Response.json({ error: 'Enter a valid email address or leave email blank.' }, { status: 400 });
  }
  if (!memberRef && !handle && !email) {
    return Response.json(
      { error: 'Provide your HeartBadge username or email so we can recognize your Freedom Heart support.' },
      { status: 400 }
    );
  }

  const units = Math.round(Number(body?.units || 1));
  if (!Number.isInteger(units) || units < 1 || units > 20) {
    return Response.json({ error: 'Device count must be between 1 and 20.' }, { status: 400 });
  }

  const status = VALID_STATUSES.has(body?.status) ? body.status : 'pledged_intent';
  const note = String(body?.note || '').trim().slice(0, 240) || null;
  const nowIso = new Date().toISOString();

  try {
    let existing = null;
    if (memberRef) {
      existing = await env.DB
        .prepare('SELECT id FROM freedom_pledges WHERE campaign_id IN (?, ?) AND heartbadge_member_ref = ? LIMIT 1')
        .bind(LEGACY_CAMPAIGN_IDS[0], LEGACY_CAMPAIGN_IDS[1], memberRef)
        .first();
    }
    if (!existing && email) {
      existing = await env.DB
        .prepare('SELECT id FROM freedom_pledges WHERE campaign_id IN (?, ?) AND email = ? LIMIT 1')
        .bind(LEGACY_CAMPAIGN_IDS[0], LEGACY_CAMPAIGN_IDS[1], email)
        .first();
    }

    let id;
    let updated = false;
    if (existing?.id) {
      id = existing.id;
      updated = true;
      await env.DB
        .prepare(
          `UPDATE freedom_pledges
             SET handle = COALESCE(?, handle),
                 display_name = COALESCE(?, display_name),
                 email = COALESCE(?, email),
                 heartbadge_member_ref = COALESCE(?, heartbadge_member_ref),
                 units = ?,
                 pledge_status = ?,
                 purism_acknowledged = 1,
                 note = COALESCE(?, note),
                 updated_at = ?
           WHERE id = ?`
        )
        .bind(handle, displayName, email, memberRef, units, status, note, nowIso, id)
        .run();
    } else {
      id = makePledgeId();
      await env.DB
        .prepare(
          `INSERT INTO freedom_pledges
            (id, campaign_id, heartbadge_member_ref, handle, display_name, email, units, pledge_status, purism_acknowledged, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
        )
        .bind(id, CAMPAIGN_ID, memberRef, handle, displayName, email, units, status, note, nowIso, nowIso)
        .run();
    }

    const community = await readCampaignSummary(env.DB);
    return Response.json(
      {
        ok: true,
        id,
        updated,
        status,
        units,
        handle,
        nonCustodial: true,
        campaignUrl: PURISM_CAMPAIGN_URL,
        community,
        message:
          status === 'ordered_on_purism'
            ? 'Thank you! Your Librem 5 v2 support is logged for commemorative Freedom Heart recognition. No payment was collected by Steadwell.'
            : 'Support logged! Complete your pledge directly on puri.sm — no payment is collected by Steadwell.',
      },
      { status: updated ? 200 : 201 }
    );
  } catch (err) {
    return Response.json(
      { error: 'Could not save supporter intent right now. Please try again.' },
      { status: 500 }
    );
  }
}

export async function onRequestGet(context) {
  return handleGetFreedomPledge(context);
}

export async function onRequestPost(context) {
  return handleCreateFreedomPledge(context);
}
