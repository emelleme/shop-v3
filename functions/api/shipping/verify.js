// Lightweight, privacy-preserving shipping address verification.
// Runs deterministic format checks locally and (for US 5-digit ZIP codes only)
// cross-checks city/state via keyless zippopotam.us — NO street address or name PII
// ever leaves our server.
import { validateShippingAddressFormat } from '../../_lib/trellis-thread.mjs';

const HEADERS = { 'Cache-Control': 'no-store' };

export async function handleVerifyShippingAddress({ request, fetchImpl = fetch }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, errors: ['Invalid JSON payload.'], warnings: [] }, { status: 400, headers: HEADERS });
  }

  const addr = body?.shippingAddress || body || {};
  const name = body?.shippingName || body?.name || '';
  const check = validateShippingAddressFormat(addr, name);
  const warnings = [...check.warnings];
  const errors = [...check.errors];
  let zipMatched = null;
  let suggested = null;

  if (check.ok && check.normalized?.country === 'US') {
    const zip5 = check.normalized.postal_code.slice(0, 5);
    if (/^\d{5}$/.test(zip5)) {
      try {
        const res = await fetchImpl(`https://api.zippopotam.us/us/${zip5}`, {
          headers: { Accept: 'application/json' },
        });
        if (res.status === 404) {
          errors.push(`US ZIP code ${zip5} was not found.`);
          zipMatched = false;
        } else if (res.ok) {
          const data = await res.json();
          const places = Array.isArray(data?.places) ? data.places : [];
          if (places.length) {
            const first = places[0];
            const zipState = String(first['state abbreviation'] || '').toUpperCase();
            const zipCities = places.map((p) => String(p['place name'] || '').trim());
            const inputCity = check.normalized.city.toLowerCase();
            const inputState = check.normalized.state.toUpperCase();
            const stateOk = !zipState || zipState === inputState;
            const cityOk = zipCities.some((c) => c.toLowerCase() === inputCity);
            zipMatched = stateOk && cityOk;
            if (!stateOk) {
              errors.push(`ZIP ${zip5} belongs to ${zipState}, not ${inputState}.`);
              suggested = { city: zipCities[0] || check.normalized.city, state: zipState };
            } else if (!cityOk) {
              warnings.push(`ZIP ${zip5} usually maps to ${zipCities.slice(0, 2).join(' / ')}, ${zipState}. Double-check "${check.normalized.city}".`);
              suggested = { city: zipCities[0] || check.normalized.city, state: zipState };
            }
          }
        }
      } catch {
        // Upstream lookup unavailable — degrade cleanly to format-only validation.
        zipMatched = null;
      }
    }
  }

  return Response.json(
    {
      ok: errors.length === 0,
      verified: errors.length === 0 && zipMatched === true,
      zipMatched,
      errors,
      warnings,
      suggested,
      normalized: check.normalized,
    },
    { status: 200, headers: HEADERS }
  );
}

export function onRequestPost({ request }) {
  return handleVerifyShippingAddress({ request });
}
