// Member-facing language shared by the storefront and the program dashboard.
export const commissionLabels = {
  awaiting_payment: 'Awaiting payment',
  payment_verification: 'Verifying payment',
  ready_to_credit: 'Ready to credit',
  pending_review: 'Under review',
  approved: 'Approved',
  credited: 'Credited',
  paid: 'Settled',
  ineligible: 'Ineligible',
  needs_clawback: 'Refund under review',
  settlement_review: 'Needs adjustment',
  reversed: 'Reversed',
};

export function referralLinks(data, origin) {
  const param = encodeURIComponent(data.shareParam || data.referralCode || '');
  const links = data.links || {};
  return {
    vanityUrl: links.vanityUrl || (param && `${origin}/${param}`),
    queryUrl: links.queryUrl || (param && `${origin}/?ref=${param}`),
    roboticsUrl: links.roboticsUrl || (param && `${origin}/?ref=${param}#robotics`),
  };
}

// The program can be disabled while individual catalog entries still carry rates.
export function commissionEstimate(registry, entry, units = 1, plan = 'turnkey') {
  if (!registry?.enabled || !entry || entry.status !== 'live' || entry.excluded ||
      !(entry.rateBps > 0) || !(entry.priceCents > 0)) return null;
  const unitCents = entry.depositCents && plan === 'deposit' ? entry.depositCents : entry.priceCents;
  const subtotal = unitCents * units;
  return { subtotal, commission: Math.round(subtotal * entry.rateBps / 10000) };
}
