import {
  getHeartBadgeConfig,
  isHeartBadgeAdmin,
  readHeartBadgeSession,
  timingSafeEqual,
} from './heartbadge.mjs';

export function adminHeaders() {
  return {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  };
}

export async function getAdminActor(request, env) {
  const hb = await readHeartBadgeSession(request, env, { liveCheck: false });
  if (hb.connected && hb.session && isHeartBadgeAdmin(hb.session, env)) {
    return `hb:${hb.session.displayId || hb.session.handle || hb.session.memberRef || 'admin'}`;
  }
  return 'admin:token';
}

export async function requireAdmin(request, env, { fetchImpl = fetch } = {}) {
  if (!env?.DB) {
    return Response.json({ error: 'Database is not configured.' }, { status: 503, headers: adminHeaders() });
  }

  // 1. Check verified HeartBadge HttpOnly session cookie (only allowlisted handles, default 'tank').
  const hb = await readHeartBadgeSession(request, env, { liveCheck: true, fetchImpl });
  if (hb.connected && hb.session) {
    if (isHeartBadgeAdmin(hb.session, env)) {
      return null;
    }
    return Response.json(
      {
        error: `Admin console is restricted to authorized Steadwell admins. Signed in as ${hb.session.displayId || hb.session.handle || 'member'}.`,
        code: 'forbidden_member',
        displayId: hb.session.displayId,
      },
      { status: 403, headers: adminHeaders() }
    );
  }

  // 2. Backwards-compatible CLI / break-glass ADMIN_API_TOKEN header check.
  const configuredToken = typeof env?.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || (request.headers.get('x-admin-token') || '').trim();
  if (configuredToken && token && timingSafeEqual(token, configuredToken)) {
    return null;
  }

  // 3. Fail closed: 503 if neither HeartBadge nor ADMIN_API_TOKEN is configured yet.
  const hbCfg = getHeartBadgeConfig(env, request);
  const hasSessionSecret = Boolean(
    (typeof env?.HEARTBADGE_SESSION_SECRET === 'string' && env.HEARTBADGE_SESSION_SECRET.trim()) ||
    hbCfg.anyLaneEnabled
  );
  if (!configuredToken && !hasSessionSecret) {
    return Response.json(
      { error: 'Admin console is locked. Configure HeartBadge Connect (HEARTBADGE_RP_KEY) or ADMIN_API_TOKEN in Cloudflare Pages.' },
      { status: 503, headers: adminHeaders() }
    );
  }

  return Response.json(
    { error: 'Connect an authorized HeartBadge admin account to continue.', code: 'auth_required' },
    { status: 401, headers: adminHeaders() }
  );
}
