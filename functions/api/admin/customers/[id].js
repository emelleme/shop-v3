import { adminHeaders, requireAdmin } from '../../../_lib/admin.mjs';

export async function onRequestPatch({ request, env, params }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const id = String(params?.id || '').trim();
  const existing = await env.DB.prepare(`SELECT * FROM customers WHERE id = ? LIMIT 1`).bind(id).first();
  if (!existing) {
    return Response.json({ error: 'Customer not found.' }, { status: 404, headers: adminHeaders() });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: adminHeaders() });
  }
  const tags = body.tags !== undefined ? String(body.tags || '').slice(0, 300) : existing.tags;
  const notes = body.notes !== undefined ? String(body.notes || '').slice(0, 2000) : existing.notes;
  await env.DB.prepare(`UPDATE customers SET tags = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(tags, notes, id)
    .run();
  const updated = await env.DB.prepare(`SELECT * FROM customers WHERE id = ? LIMIT 1`).bind(id).first();
  return Response.json({ customer: updated }, { headers: adminHeaders() });
}
