import { adminHeaders, requireAdmin } from '../../_lib/admin.mjs';
import {
  listEmailTemplatePreviews,
  resolveEmailProviderStatus,
  sendSteadwellEmail,
} from '../../_lib/email-templates.mjs';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  return Response.json(
    {
      provider: resolveEmailProviderStatus(env),
      templates: listEmailTemplatePreviews(),
    },
    { headers: adminHeaders() }
  );
}

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: adminHeaders() });
  }

  const templateId = String(body?.templateId || '').trim();
  const to = String(body?.to || '').trim();
  try {
    const result = await sendSteadwellEmail({ env, to, templateId, data: body?.data || null });
    return Response.json(result, { status: result.sent ? 200 : 202, headers: adminHeaders() });
  } catch (err) {
    return Response.json({ error: err.message || 'Could not send test email.' }, { status: 400, headers: adminHeaders() });
  }
}
