// Steadwell Academy training add-on: limited first-come-first-served seats,
// per-order enrollment lifecycle, and Steadwell Heart Badge completion credentials.
import { TRAINING_BADGE_NAME, trainingPackages } from '../../dist/model.mjs';

export { TRAINING_BADGE_NAME };
export const TRAINING_TAX_CODE = 'txcd_20060045';
export const TRAINING_PROGRAM_ID = 'steadwell-academy-training';
const CAPACITY_STATUSES = "('held', 'enrolled', 'completed')";

const enc = new TextEncoder();

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeTrainingPackageId(raw) {
  const id = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return Object.hasOwn(trainingPackages, id) ? id : null;
}

export function defaultTrainingPackage(rawId) {
  const id = normalizeTrainingPackageId(rawId);
  const p = id ? trainingPackages[id] : null;
  if (!p) return null;
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    priceCents: p.price,
    seatsTotal: p.seats,
    seatsClaimed: null,
    seatsRemaining: null,
    soldOut: false,
    active: true,
  };
}

function mapPackage(row, claimed) {
  const seatsTotal = Number.isInteger(row.seats_total) ? row.seats_total : 0;
  const seatsClaimed = Number.isInteger(claimed) ? claimed : 0;
  const seatsRemaining = Math.max(0, seatsTotal - seatsClaimed);
  return {
    id: row.id,
    sku: trainingPackages[row.id]?.sku || `steadwell-training-${row.id}`,
    name: row.name,
    priceCents: row.price_cents,
    seatsTotal,
    seatsClaimed,
    seatsRemaining,
    soldOut: seatsRemaining <= 0,
    active: Boolean(row.active),
  };
}

async function claimedSeats(db, packageId) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM training_enrollments WHERE package_id = ? AND status IN ${CAPACITY_STATUSES}`)
    .bind(packageId)
    .first();
  return Number(row?.n || 0);
}

export function defaultTrainingSnapshot() {
  return {
    available: false,
    badgeName: TRAINING_BADGE_NAME,
    packages: Object.keys(trainingPackages).map((id) => defaultTrainingPackage(id)),
  };
}

export async function getTrainingPackage(db, rawId) {
  const id = normalizeTrainingPackageId(rawId);
  if (!id || !db) return null;
  const row = await db
    .prepare(`SELECT id, name, price_cents, seats_total, active FROM training_packages WHERE id = ? LIMIT 1`)
    .bind(id)
    .first();
  if (!row || !row.active) return null;
  const claimed = await claimedSeats(db, id);
  return mapPackage(row, claimed);
}

export async function listTrainingAvailability(db) {
  if (!db) return defaultTrainingSnapshot();
  try {
    const res = await db
      .prepare(`SELECT id, name, price_cents, seats_total, active FROM training_packages ORDER BY price_cents ASC, id ASC`)
      .all();
    const packages = [];
    for (const row of res.results || []) {
      const claimed = await claimedSeats(db, row.id);
      packages.push(mapPackage(row, claimed));
    }
    if (!packages.length) return defaultTrainingSnapshot();
    return { available: true, badgeName: TRAINING_BADGE_NAME, packages };
  } catch {
    return defaultTrainingSnapshot();
  }
}

// Resolve a requested package with DB authority when a database is attached.
// Without a database (e.g. offline quote tooling) fall back to the published package defaults.
export async function resolveTrainingSelection(db, rawId) {
  const id = normalizeTrainingPackageId(rawId);
  if (!id) return { ok: true, package: null };
  if (!db) {
    const fallback = defaultTrainingPackage(id);
    return fallback ? { ok: true, package: fallback } : { ok: false, reason: 'unavailable' };
  }
  const pkg = await getTrainingPackage(db, id);
  if (!pkg) return { ok: false, reason: 'unavailable' };
  if (pkg.soldOut) return { ok: false, reason: 'sold_out', package: pkg };
  return { ok: true, package: pkg };
}

// Atomic first-come-first-served seat reservation: the conditional INSERT only
// succeeds while claimed seats (held + enrolled + completed) stay under seats_total.
export async function claimTrainingSeat(db, { orderId, packageId, memberRef = null, handle = null }) {
  const id = normalizeTrainingPackageId(packageId);
  if (!id) return { ok: false, reason: 'unavailable' };
  const pkg = await getTrainingPackage(db, id);
  if (!pkg) return { ok: false, reason: 'unavailable' };
  if (pkg.soldOut) return { ok: false, reason: 'sold_out', package: pkg };

  const enrollmentId = crypto.randomUUID();
  const res = await db
    .prepare(
      `INSERT INTO training_enrollments (id, order_id, package_id, package_name, price_cents, status, member_ref, handle)
       SELECT ?, ?, ?, ?, ?, 'held', ?, ?
       WHERE (SELECT COUNT(*) FROM training_enrollments WHERE package_id = ? AND status IN ${CAPACITY_STATUSES})
         < (SELECT seats_total FROM training_packages WHERE id = ? AND active = 1)`
    )
    .bind(enrollmentId, orderId, id, pkg.name, pkg.priceCents, memberRef, handle, id, id)
    .run();
  const changes = Number(res?.meta?.changes ?? 0);
  if (changes < 1) {
    const fresh = await getTrainingPackage(db, id).catch(() => null);
    return { ok: false, reason: 'sold_out', package: fresh || pkg };
  }
  return { ok: true, enrollment: await getTrainingEnrollmentForOrder(db, orderId), package: pkg };
}

function mapEnrollment(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    packageId: row.package_id,
    packageName: row.package_name,
    priceCents: row.price_cents,
    status: row.status,
    memberRef: row.member_ref || null,
    handle: row.handle || null,
    credentialId: row.credential_id || null,
    badgeHash: row.badge_hash || null,
    completedAt: row.completed_at || null,
    badgeIssuedAt: row.badge_issued_at || null,
    completedBy: row.completed_by || null,
    createdAt: row.created_at || null,
  };
}

export async function getTrainingEnrollmentForOrder(db, orderId) {
  if (!db || !orderId) return null;
  try {
    const row = await db
      .prepare(
        `SELECT id, order_id, package_id, package_name, price_cents, status, member_ref, handle,
                credential_id, badge_hash, completed_at, badge_issued_at, completed_by, created_at
         FROM training_enrollments WHERE order_id = ? LIMIT 1`
      )
      .bind(orderId)
      .first();
    return row ? mapEnrollment(row) : null;
  } catch {
    return null;
  }
}

export async function confirmTrainingEnrollment(db, orderId) {
  if (!db || !orderId) return null;
  try {
    const before = await getTrainingEnrollmentForOrder(db, orderId);
    if (!before || before.status !== 'held') return null;
    const res = await db
      .prepare(`UPDATE training_enrollments SET status = 'enrolled', updated_at = datetime('now') WHERE order_id = ? AND status = 'held'`)
      .bind(orderId)
      .run();
    if (Number(res?.meta?.changes ?? 0) < 1) return null;
    return getTrainingEnrollmentForOrder(db, orderId);
  } catch {
    return null;
  }
}

// Release a held/enrolled seat back to inventory (expired checkout, failed payment, full refund).
// Completed trainings keep their seat and Heart Badge.
export async function releaseTrainingEnrollment(db, orderId, { status = 'released' } = {}) {
  if (!db || !orderId) return null;
  const next = status === 'refunded' ? 'refunded' : 'released';
  try {
    const before = await getTrainingEnrollmentForOrder(db, orderId);
    if (!before || !['held', 'enrolled'].includes(before.status)) return null;
    const res = await db
      .prepare(`UPDATE training_enrollments SET status = ?, updated_at = datetime('now') WHERE order_id = ? AND status IN ('held', 'enrolled')`)
      .bind(next, orderId)
      .run();
    if (Number(res?.meta?.changes ?? 0) < 1) return null;
    return getTrainingEnrollmentForOrder(db, orderId);
  } catch {
    return null;
  }
}



export function badgeFromEnrollment(enrollment) {
  if (!enrollment?.credentialId) return null;
  return {
    name: TRAINING_BADGE_NAME,
    credentialId: enrollment.credentialId,
    badgeHash: enrollment.badgeHash,
    issuedAt: enrollment.badgeIssuedAt || enrollment.completedAt || null,
  };
}

// Mark a paid training complete and award the Steadwell Heart Badge credential.
export async function completeTrainingEnrollment(db, { orderId, actor = 'admin' } = {}) {
  if (!db || !orderId) return { ok: false, reason: 'not_found' };
  const existing = await getTrainingEnrollmentForOrder(db, orderId);
  if (!existing) return { ok: false, reason: 'not_found' };
  if (existing.status === 'completed') {
    return { ok: true, alreadyCompleted: true, enrollment: existing, badge: badgeFromEnrollment(existing) };
  }
  if (existing.status !== 'enrolled') {
    return { ok: false, reason: 'not_enrolled', enrollment: existing };
  }

  const completedAt = new Date().toISOString();
  const canonical = JSON.stringify({
    badge: TRAINING_BADGE_NAME,
    programId: TRAINING_PROGRAM_ID,
    packageId: existing.packageId,
    packageName: existing.packageName,
    orderId: existing.orderId,
    memberRef: existing.memberRef || null,
    completedAt,
    operator: 'Emelle Me, LLC d/b/a Steadwell Solutions',
  });
  const badgeHash = `sha256:${await sha256Hex(canonical)}`;
  const credentialDigest = await sha256Hex(`${TRAINING_PROGRAM_ID}:${existing.orderId}:${existing.packageId}`);
  const credentialId = `SW-HB-${credentialDigest.slice(0, 12).toUpperCase()}`;

  const res = await db
    .prepare(
      `UPDATE training_enrollments
       SET status = 'completed', completed_at = ?, badge_issued_at = ?, credential_id = ?, badge_hash = ?, completed_by = ?, updated_at = datetime('now')
       WHERE order_id = ? AND status = 'enrolled'`
    )
    .bind(completedAt, completedAt, credentialId, badgeHash, actor, existing.orderId)
    .run();
  if (Number(res?.meta?.changes ?? 0) < 1) {
    const fresh = await getTrainingEnrollmentForOrder(db, existing.orderId);
    if (fresh?.status === 'completed') {
      return { ok: true, alreadyCompleted: true, enrollment: fresh, badge: badgeFromEnrollment(fresh) };
    }
    return { ok: false, reason: 'concurrent' };
  }
  const enrollment = await getTrainingEnrollmentForOrder(db, existing.orderId);
  return { ok: true, enrollment, badge: badgeFromEnrollment(enrollment) };
}
