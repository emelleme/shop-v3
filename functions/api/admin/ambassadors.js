import { adminHeaders, requireAdmin, getAdminActor } from '../../_lib/admin.mjs';
import {
  ambassadorPolicy,
  attachReferrerToOrder,
  commissionStatus,
  creditCommissionToHeartBadge,
  listAmbassadorSales,
  readAmbassadorRenewal,
  readAmbassadorSale,
  reverseCommissionOnHeartBadge,
  summarizeSales,
} from '../../_lib/ambassadors.mjs';
import { reconcileInitialAccess, refreshRenewalPayment } from '../../_lib/ambassador-access.mjs';
import { logOrderEvent } from '../../_lib/crm.mjs';

const json = (body, status = 200) => Response.json(body, { status, headers: adminHeaders() });

// Conditional SQL guards recheck payment/refund/discount/self-referral at write time.
// Per policy: immediate credit after Stripe payment settles (no delivery or 14-day hold).
const SALE_GUARD = `EXISTS (SELECT 1 FROM orders o WHERE o.id=ambassador_sales.order_id
  AND o.stripe_mode='live' AND o.status='paid' AND o.fulfillment_status!='canceled'
  AND (ambassador_sales.requires_invoice=0 OR ambassador_sales.initial_invoice_verified=1)
  AND ambassador_sales.payment_review_required=0 AND COALESCE(o.amount_refunded_cents,0)=0
  AND COALESCE(o.discount_cents,0)=0
  AND o.total_cents-o.shipping_cents-o.tax_cents>=o.subtotal_cents
  AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=ambassador_sales.member_ref))`;

const RENEWAL_GUARD = `ambassador_access_renewals.payment_review_required=0
  AND ambassador_access_renewals.amount_refunded_cents=0
  AND EXISTS (SELECT 1 FROM ambassador_sales a JOIN orders o ON o.id=a.order_id
    WHERE a.order_id=ambassador_access_renewals.order_id
      AND a.initial_invoice_verified=1 AND a.review_state!='rejected' AND a.payment_review_required=0
      AND o.status='paid' AND o.stripe_mode='live' AND COALESCE(o.amount_refunded_cents,0)=0
      AND (o.heartbadge_member_ref IS NULL OR o.heartbadge_member_ref!=a.member_ref))`;

async function listResponse(env, nowMs, extra = {}) {
  const sales = await listAmbassadorSales(env.DB, { nowMs });
  return json({
    ok: true,
    policy: ambassadorPolicy(env, nowMs),
    sales,
    totals: summarizeSales(sales),
    ...extra,
  });
}

export async function handleAdminAmbassadors({ request, env, nowMs = Date.now(), fetchImpl = fetch }) {
  const denied = await requireAdmin(request, env, { fetchImpl });
  if (denied) return denied;
  try {
    if (request.method === 'PATCH') {
      if (request.headers.get('Origin') !== new URL(request.url).origin) {
        return json({ error: 'Invalid request origin.' }, 403);
      }
      const body = await request.json().catch(() => null);
      const action = String(body?.action || '');
      const actor = await getAdminActor(request, env);

      // Admin backfill / edit / clear referrer on any order
      if (action === 'assign_referrer') {
        const orderId = String(body?.orderId || body?.entryId || '').trim();
        if (!orderId) return json({ error: 'orderId is required.' }, 400);
        const result = await attachReferrerToOrder(env.DB, env, {
          orderId,
          rawReferrer: body?.referrer ?? body?.referralCode ?? '',
          actor,
          fetchImpl,
          nowMs,
        });
        if (!result.ok) return json({ error: result.error }, result.status || 400);
        return listResponse(env, nowMs, { updatedOrderId: result.orderId, cleared: Boolean(result.cleared) });
      }

      const entryId = body?.entryId || body?.orderId;
      if (
        typeof entryId !== 'string' ||
        !['approve', 'reject', 'record_paid', 'verify_payment', 'credit_heartbadge', 'reverse_heartbadge'].includes(action)
      ) {
        return json({ error: 'Invalid review action.' }, 400);
      }
      const renewal = body.kind === 'access_renewal';
      const read = () => (renewal ? readAmbassadorRenewal(env.DB, entryId) : readAmbassadorSale(env.DB, entryId));
      let row = await read();
      if (!row) return json({ error: 'Referral sale not found.' }, 404);

      if (
        action === 'verify_payment' ||
        (['approve', 'record_paid', 'credit_heartbadge'].includes(action) && (renewal || row.requires_invoice))
      ) {
        const ok = renewal
          ? await refreshRenewalPayment({ env, invoiceId: entryId, fetchImpl })
          : await reconcileInitialAccess({ env, orderId: entryId, fetchImpl });
        if (!ok) {
          return json({ error: 'Stripe invoice payment could not be verified; commission is on hold.' }, 409);
        }
        row = await read();
        if (action === 'verify_payment') return listResponse(env, nowMs);
      }

      const status = commissionStatus(row, nowMs);
      const table = renewal ? 'ambassador_access_renewals' : 'ambassador_sales';
      const key = renewal ? 'invoice_id' : 'order_id';
      const guard = renewal ? RENEWAL_GUARD : SALE_GUARD;

      if (action === 'credit_heartbadge') {
        if (!['ready_to_credit', 'approved'].includes(status) || body.confirmReviewed !== true) {
          return json({ error: 'Only paid, eligible commissions can be credited to HeartBadge Draw.' }, 409);
        }
        const creditRes = await creditCommissionToHeartBadge(
          env,
          {
            entryId: renewal ? `renewal:${entryId}` : `order:${entryId}`,
            orderNumber: row.order_number,
            memberRef: row.member_ref,
            referralCode: row.hb_referral_code || row.referrer_hb_code || null,
            username: row.handle || row.referrer_label || null,
            amountUsdCents: row.commission_cents,
            note: renewal
              ? `Steadwell Access renewal commission · ${row.order_number}`
              : `Steadwell Shop referral commission · ${row.order_number}`,
          },
          fetchImpl
        );
        const settlementRef = creditRes.lotId ? `hb_lot:${creditRes.lotId}` : `hb_ledger:${creditRes.ledgerId}`;
        const result = await env.DB.prepare(
          `UPDATE ${table}
           SET review_state = 'paid',
               hb_credit_status = 'credited',
               hb_ledger_id = ?,
               hb_lot_id = ?,
               hb_credited_at = datetime('now'),
               settlement_ref = ?,
               settled_at = datetime('now'),
               reviewed_by = ?,
               reviewed_at = datetime('now')
           WHERE ${key} = ?
             AND hb_credit_status != 'credited'
             AND review_state IN ('pending', 'approved')
             AND ${guard}`
        )
          .bind(creditRes.ledgerId || null, creditRes.lotId || null, settlementRef, actor, entryId)
          .run();
        if (!result.meta?.changes) {
          return json({ error: 'Commission state changed; refresh before retrying.' }, 409);
        }
        await logOrderEvent(env.DB, {
          orderId: row.order_id,
          actor,
          eventType: 'commission_credited_heartbadge',
          summary: `Credited $${(row.commission_cents / 100).toFixed(2)} to @${row.handle || row.referrer_label || row.member_ref} in HeartBadge Draw.`,
          data: {
            entryId,
            kind: renewal ? 'access_renewal' : 'checkout',
            ledgerId: creditRes.ledgerId,
            lotId: creditRes.lotId,
            duplicate: Boolean(creditRes.duplicate),
          },
        });
        return listResponse(env, nowMs, { credited: creditRes });
      }

      if (action === 'reverse_heartbadge') {
        if (row.hb_credit_status !== 'credited' || body.confirmReviewed !== true) {
          return json({ error: 'Only HeartBadge-credited commissions can be reversed.' }, 409);
        }
        const reason = String(body.reason || `Order ${row.order_number} refunded/disputed`).trim().slice(0, 200);
        const revRes = await reverseCommissionOnHeartBadge(
          env,
          {
            entryId: renewal ? `renewal:${entryId}` : `order:${entryId}`,
            orderNumber: row.order_number,
            memberRef: row.member_ref,
            referralCode: row.hb_referral_code || row.referrer_hb_code || null,
            username: row.handle || row.referrer_label || null,
            reason,
          },
          fetchImpl
        );
        await env.DB.prepare(
          `UPDATE ${table}
           SET review_state = 'rejected',
               hb_credit_status = 'reversed',
               hb_reversed_at = datetime('now'),
               hb_reclaimed_cents = ?,
               hb_debt_cents = ?,
               reviewed_by = ?,
               reviewed_at = datetime('now')
           WHERE ${key} = ?`
        )
          .bind(Number(revRes.reclaimedCents || 0), Number(revRes.debtAddedCents || 0), actor, entryId)
          .run();
        await logOrderEvent(env.DB, {
          orderId: row.order_id,
          actor,
          eventType: 'commission_reversed_heartbadge',
          summary: `Reversed $${(row.commission_cents / 100).toFixed(2)} in HeartBadge (reclaimed $${(Number(revRes.reclaimedCents || 0) / 100).toFixed(2)}, debt $${(Number(revRes.debtAddedCents || 0) / 100).toFixed(2)}).`,
          data: { entryId, reason, ...revRes },
        });
        return listResponse(env, nowMs, { reversed: revRes });
      }

      if (action === 'record_paid') {
        const ref = String(body.settlementRef || '').trim();
        if (!['ready_to_credit', 'approved'].includes(status) || body.confirmReviewed !== true || !ref || ref.length > 120) {
          return json({ error: 'Eligible sale and external USD settlement reference required.' }, 409);
        }
        const result = await env.DB.prepare(
          `UPDATE ${table}
           SET review_state = 'paid',
               settlement_ref = ?,
               settled_at = datetime('now'),
               reviewed_by = ?,
               reviewed_at = datetime('now')
           WHERE ${key} = ?
             AND review_state IN ('pending', 'approved')
             AND ${guard}`
        )
          .bind(ref, actor, entryId)
          .run();
        if (!result.meta?.changes) return json({ error: 'Sale changed; refresh before reviewing.' }, 409);
      } else {
        const approve = action === 'approve';
        if (
          (approve && (!['ready_to_credit', 'pending_review'].includes(status) || body.confirmReviewed !== true)) ||
          (!approve && !['pending', 'approved'].includes(row.review_state))
        ) {
          return json({ error: 'Sale is not eligible for this review action.' }, 409);
        }
        const result = await env.DB.prepare(
          `UPDATE ${table}
           SET review_state = ?, reviewed_by = ?, reviewed_at = datetime('now')
           WHERE ${key} = ? AND review_state = ? AND (? = 0 OR (${guard}))`
        )
          .bind(approve ? 'approved' : 'rejected', actor, entryId, row.review_state, Number(approve))
          .run();
        if (!result.meta?.changes) return json({ error: 'Sale changed; refresh before reviewing.' }, 409);
      }
    }
    return listResponse(env, nowMs);
  } catch (err) {
    console.error('ambassador_admin_unavailable', err.message);
    return json({ error: err.message || 'Ambassador review is temporarily unavailable.' }, 503);
  }
}

export const onRequestGet = handleAdminAmbassadors;
export const onRequestPatch = handleAdminAmbassadors;
