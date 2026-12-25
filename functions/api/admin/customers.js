import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const stmt = q
    ? env.DB.prepare(
        `SELECT * FROM customers
         WHERE LOWER(email) LIKE ? OR LOWER(COALESCE(name, '')) LIKE ? OR LOWER(COALESCE(phone, '')) LIKE ? OR LOWER(COALESCE(tags, '')) LIKE ?
         ORDER BY COALESCE(last_order_at, created_at) DESC LIMIT 200`
      ).bind(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : env.DB.prepare(
        `SELECT * FROM customers ORDER BY COALESCE(last_order_at, created_at) DESC LIMIT 200`
      );
  const res = await stmt.all();
  return Response.json({ customers: res.results || [] }, { headers: adminHeaders() });
}
