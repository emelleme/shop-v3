import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';
import {
  ambassadorPolicy,
  getActiveAmbassadorAgreement,
  getAmbassador,
  joinAmbassador,
  listAmbassadorSales,
  recordAmbassadorAgreement,
  summarizeSales,
  syncAmbassadorHandle,
} from '../../_lib/ambassadors.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (body, status = 200) => Response.json(body, { status, headers });

function isBadgeDisplayId(value) {
  return /^HB-[FL]-/i.test(String(value || '').trim());
}

export async function handleMemberAmbassador({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  if (!env?.DB) return json({ error: 'Database not configured.' }, 503);
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef || hb.session.method === 'test_pass') {
    return json({ error: 'Connect your HeartBadge to continue.' }, 401);
  }
  const policy = ambassadorPolicy(env, nowMs);
  const reqOrigin = new URL(request.url).origin;
  const shopBase = String(env?.SITE_URL || reqOrigin || 'https://shop.steadwell.solutions').replace(/\/+$/, '');

  try {
    let member = await getAmbassador(env.DB, hb.session.memberRef);
    let agreement = await getActiveAmbassadorAgreement(env.DB, hb.session.memberRef);

    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== reqOrigin) {
        return json({ error: 'Invalid request origin.' }, 403);
      }
      const body = await request.json().catch(() => null);
      if (body?.action === 'sync_handle') {
        const sync = await syncAmbassadorHandle(env.DB, env, hb.session, body?.handle || body?.input || '', {
          fetchImpl,
        });
        if (!sync.ok) return json({ error: sync.error }, sync.status || 400);
        member = sync.member;
      } else {
        if (!policy.enabled) return json({ error: 'Ambassador enrollment is not open.' }, 409);
        if (body?.accept !== true) return json({ error: 'Confirm the ambassador program conditions.' }, 400);
        member = await joinAmbassador(env.DB, hb.session);
        agreement = await recordAmbassadorAgreement(env.DB, hb.session, policy);
        const policiesAccepted = [
          ['ambassador', agreement?.agreementVersion || policy.agreements?.agreementVersion || 'ambassador-v0.1-draft'],
          ['commissions', agreement?.commissionScheduleVersion || policy.scheduleVersion],
          ['transparency', agreement?.disclosurePolicyVersion || policy.agreements?.disclosurePolicyVersion || 'disclosure-v0.1-draft'],
        ];
        for (const [policyId, policyVersion] of policiesAccepted) {
          await env.DB
            .prepare(`INSERT INTO policy_acceptances (id, order_id, policy_id, policy_version, actor_ref) VALUES (?, NULL, ?, ?, ?)`)
            .bind(crypto.randomUUID(), policyId, policyVersion, hb.session.memberRef)
            .run()
            .catch(() => {});
        }
      }
    }

    const sales = await listAmbassadorSales(env.DB, { memberRef: hb.session.memberRef, nowMs });
    const rawHandle = member?.handle || hb.session.handle || hb.session.displayId || null;
    const cleanUsername = rawHandle && !isBadgeDisplayId(rawHandle) ? rawHandle : null;
    const shareParam = cleanUsername || member?.hb_referral_code || member?.referral_code || null;
    const drawBase = String(env?.HEARTBADGE_API_BASE || 'https://heartbadge.com').replace(/\/+$/, '');

    const links = shareParam
      ? {
          vanityUrl: `${shopBase}/${encodeURIComponent(shareParam)}`,
          queryUrl: `${shopBase}/?ref=${encodeURIComponent(shareParam)}`,
          roboticsUrl: `${shopBase}/?ref=${encodeURIComponent(shareParam)}#robotics`,
          startUrl: `${shopBase}/start/`,
        }
      : {
          vanityUrl: null,
          queryUrl: null,
          roboticsUrl: null,
          startUrl: `${shopBase}/start/`,
        };

    return json({
      ok: true,
      policy,
      registry: policy,
      agreement,
      agreementCurrent: Boolean(
        agreement &&
          agreement.programStatus === 'active' &&
          agreement.agreementVersion === policy.agreements?.agreementVersion &&
          agreement.commissionScheduleVersion === policy.scheduleVersion
      ),
      needsHandleSync: !cleanUsername,
      referralCode: member?.referral_code || null,
      hbReferralCode: member?.hb_referral_code || null,
      shareHandle: cleanUsername || rawHandle,
      shareParam,
      links,
      hbDrawUrl: `${drawBase}/dashboard`,
      sales,
      totals: summarizeSales(sales),
    });
  } catch (err) {
    console.error('ambassador_member_unavailable', err.message);
    return json({ error: 'Ambassador dashboard is temporarily unavailable.' }, 503);
  }
}

export const onRequestGet = handleMemberAmbassador;
export const onRequestPost = handleMemberAmbassador;
