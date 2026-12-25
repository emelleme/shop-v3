import { ambassadorPolicy, normalizeReferrerQuery, resolveReferrerIdentity } from '../../_lib/ambassadors.mjs';
import { readHeartBadgeSession } from '../../_lib/heartbadge.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (body, status = 200) => Response.json(body, { status, headers });

export async function handleResolveReferral({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  if (!env?.DB) return json({ ok: false, error: 'Database not configured.' }, 503);
  const body = await request.json().catch(() => null);
  const rawInput = normalizeReferrerQuery(body?.input || body?.referrer || body?.code || '');
  if (!rawInput) return json({ ok: true, found: false, reason: 'empty' });

  const policy = ambassadorPolicy(env, nowMs);
  if (!policy.enabled) {
    return json({ ok: true, found: false, reason: 'program_paused' });
  }

  try {
    const resolved = await resolveReferrerIdentity(env.DB, env, rawInput, { fetchImpl, upsert: false });
    if (!resolved.found || !resolved.memberRef) {
      return json({ ok: true, found: false, reason: resolved.reason || 'not_found' });
    }
    const hb = await readHeartBadgeSession(request, env, { liveCheck: false, fetchImpl }).catch(() => ({ connected: false, session: null }));
    if (hb.connected && hb.session?.memberRef && hb.session.memberRef === resolved.memberRef) {
      return json({ ok: true, found: false, reason: 'self_referral' });
    }
    // Never expose internal memberRef, email, or wallet to unauthenticated shoppers.
    return json({
      ok: true,
      found: true,
      label: resolved.handle ? `@${resolved.handle}` : resolved.displayId || resolved.hbReferralCode || 'HeartBadge member',
      handle: resolved.handle || null,
      code: resolved.hbReferralCode || null,
    });
  } catch (err) {
    console.error('referral_resolve_unavailable', err.message);
    return json({ ok: false, error: 'Could not verify referrer right now. Try again shortly.' }, 503);
  }
}

export const onRequestPost = handleResolveReferral;
