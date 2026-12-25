import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';
import { ambassadorPolicy, getAmbassador, joinAmbassador, listAmbassadorSales, summarizeSales } from '../../_lib/ambassadors.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (body, status = 200) => Response.json(body, { status, headers });

export async function handleMemberAmbassador({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  if (!env?.DB) return json({ error: 'Database not configured.' }, 503);
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl });
  if (!hb.connected || !hb.session?.memberRef || hb.session.method === 'test_pass') {
    return json({ error: 'Connect your HeartBadge to continue.' }, 401);
  }
  const policy = ambassadorPolicy(env, nowMs);
  try {
    let member = await getAmbassador(env.DB, hb.session.memberRef);
    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== new URL(request.url).origin) {
        return json({ error: 'Invalid request origin.' }, 403);
      }
      if (!policy.enabled) return json({ error: 'Ambassador enrollment is not open.' }, 409);
      const body = await request.json().catch(() => null);
      if (body?.accept !== true) return json({ error: 'Confirm the referral program conditions.' }, 400);
      member = await joinAmbassador(env.DB, hb.session);
    }
    const sales = await listAmbassadorSales(env.DB, { memberRef: hb.session.memberRef, nowMs });
    const handle = member?.handle || hb.session.handle || hb.session.displayId || null;
    // Any HeartBadge profile name works directly at checkout or via ?ref=<handle>.
    const shareParam = handle && !/^HB-[FL]-/i.test(handle) ? handle : member?.hb_referral_code || member?.referral_code || null;
    const drawBase = String(env?.HEARTBADGE_API_BASE || 'https://heartbadge.com').replace(/\/+$/, '');
    return json({
      ok: true,
      policy,
      referralCode: member?.referral_code || null,
      hbReferralCode: member?.hb_referral_code || null,
      shareHandle: handle,
      shareParam,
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
