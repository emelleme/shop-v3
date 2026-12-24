function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function requireAdmin(request, env) {
  if (!env?.DB) {
    return Response.json({ error: 'Database is not configured.' }, { status: 503 });
  }
  const configured = typeof env?.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (!configured) {
    return Response.json(
      { error: 'CRM admin access is locked. Add ADMIN_API_TOKEN in Cloudflare Pages to enable /admin.' },
      { status: 503 }
    );
  }
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || (request.headers.get('x-admin-token') || '').trim();
  if (!token || !timingSafeEqual(token, configured)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  return null;
}

export function adminHeaders() {
  return {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  };
}
