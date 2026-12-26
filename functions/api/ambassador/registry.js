import { resolveCommissionRegistry } from '../../_lib/commission-registry.mjs';

const headers = { 'Cache-Control': 'no-store' };

export function handleGetCommissionRegistry({ env, nowMs = Date.now() }) {
  const registry = resolveCommissionRegistry(env, nowMs);
  return Response.json(
    {
      ok: true,
      registry,
    },
    { headers }
  );
}

export const onRequestGet = handleGetCommissionRegistry;
