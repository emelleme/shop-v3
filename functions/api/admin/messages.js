import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import { listOpenMessageThreads } from '../../_lib/trellis-thread.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const threads = await listOpenMessageThreads(env.DB, 150);
  const counts = {
    total: threads.length,
    awaitingSteadwell: threads.filter((t) => t.awaiting === 'steadwell').length,
    awaitingMember: threads.filter((t) => t.awaiting === 'member').length,
    resolved: threads.filter((t) => t.loopStatus === 'resolved').length,
  };
  return Response.json({ threads, counts }, { headers: adminHeaders() });
}
