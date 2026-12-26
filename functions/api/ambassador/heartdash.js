import { timingSafeEqual } from '../../_lib/heartbadge.mjs';
import {
  ambassadorPolicy, ambassadorSharing, getActiveAmbassadorAgreement, getAmbassador, isAmbassadorAgreementCurrent,
  listAmbassadorSales, summarizeSales,
} from '../../_lib/ambassadors.mjs';

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

// Heartdash supplies the active Steadwell RP reference server-to-server. Never
// accept shop cookies, admin tokens, handles, or enrollment actions on this route.
export async function handleHeartdashSummary({ env, request, nowMs = Date.now() }) {
  const key = env.STEADWELL_DASHBOARD_READ_KEY;
  if (typeof key !== 'string' || key.length < 32 ||
      !timingSafeEqual(request.headers.get('Authorization'), 'Bearer ' + key)) {
    return json({ error: 'Unauthorized.' }, 401);
  }
  const body = await request.json().catch(() => null);
  // listAmbassadorSales without a reference is an admin query.
  if (typeof body?.memberRef !== 'string' || !/^mr_[0-9a-f]{32}$/.test(body.memberRef) ||
      Object.keys(body).length !== 1) {
    return json({ error: 'Invalid shop reference.' }, 400);
  }
  const { memberRef } = body;
  try {
    const [member, agreement, sales] = await Promise.all([
      getAmbassador(env.DB, memberRef),
      getActiveAmbassadorAgreement(env.DB, memberRef),
      listAmbassadorSales(env.DB, { memberRef, nowMs }),
    ]);
    const policy = ambassadorPolicy(env, nowMs);
    return json({
      shareParam: ambassadorSharing(member).shareParam,
      agreement: agreement && {
        status: agreement.programStatus,
        acceptedAt: agreement.acceptedAt,
        version: agreement.agreementVersion,
        schedule: agreement.commissionScheduleVersion,
        current: isAmbassadorAgreementCurrent(agreement, policy),
      },
      totals: summarizeSales(sales),
      sales: sales.map(({ orderNumber, attributedAt, kind, status, eligibleCents, commissionCents, lines }) => ({
        orderNumber, attributedAt, kind, status, eligibleCents, commissionCents,
        products: lines.map(line => line.name),
      })),
    });
  } catch {
    return json({ error: 'Unable to load Steadwell commissions.' }, 503);
  }
}

export const onRequestPost = handleHeartdashSummary;
