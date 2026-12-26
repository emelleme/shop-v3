// HeartBadge Connect authentication, signed HttpOnly session cookies, WebAuthn Level 3 passkeys,
// Proof of Pulse OIDC, and HeartBadge admin allowlist (default: 'tank') for Steadwell Shop v3.
// Protocol aligned with JET-A-ROO!!!'s verified HeartBadge RP integration.

const enc = new TextEncoder();
const dec = new TextDecoder();

export const HEARTCODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const DEFAULT_ADMIN_HEARTBADGE_USERS = ['tank'];

const DISCOVERY_CACHE_TTL_MS = 5 * 60 * 1000;
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const OIDC_TX_TTL_SEC = 300;
const OIDC_SESSION_TTL_SEC = 3600 * 8;
const PASSKEY_SESSION_TTL_SEC = 3600 * 8;
const CHALLENGE_TTL_SEC = 300;
const COSE_ALG_ES256 = -7;
const COSE_ALG_RS256 = -257;

let discoveryCache = { url: '', data: null, expiresAt: 0 };
let jwksCache = { url: '', data: null, expiresAt: 0 };

// ── Encoding & Crypto ────────────────────────────────────────────────────────

export function base64UrlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(str) {
  const binary = atob(str);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Base64Url(value) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(value));
  return base64UrlEncode(new Uint8Array(digest));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function constantTimeBytesEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function normalizeHeartCode(value) {
  return String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

export function formatHeartCode(value) {
  const norm = normalizeHeartCode(value);
  if (norm.length <= 4) return norm;
  return `${norm.slice(0, 4)}-${norm.slice(4, 8)}`;
}

export function isWellFormedHeartCode(value) {
  const norm = normalizeHeartCode(value);
  if (norm.length !== 8) return false;
  for (const ch of norm) {
    if (!HEARTCODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

export function normalizeHeartBadgeHandle(value) {
  return String(value || '').trim().replace(/^@+/, '').toLowerCase();
}

export function parseAdminHeartBadgeUsers(env) {
  const raw = typeof env?.ADMIN_HEARTBADGE_USERS === 'string' ? env.ADMIN_HEARTBADGE_USERS.trim() : '';
  const list = raw
    ? raw.split(',').map((s) => normalizeHeartBadgeHandle(s)).filter(Boolean)
    : [...DEFAULT_ADMIN_HEARTBADGE_USERS];
  return list;
}

export function extractHandleFromClaims(session) {
  const candidate =
    session?.handle ||
    session?.username ||
    session?.preferred_username ||
    session?.display_id ||
    session?.displayId ||
    '';
  const cleaned = String(candidate || '').trim().replace(/^@+/, '');
  return cleaned || null;
}

export function isHeartBadgeAdmin(session, env) {
  if (!session || typeof session !== 'object') return false;
  // Never allow QA test_pass bypass codes to escalate to admin console access.
  if (session.method === 'test_pass') return false;
  const allowlist = parseAdminHeartBadgeUsers(env);
  if (!allowlist.length) return false;

  const candidates = [
    normalizeHeartBadgeHandle(session.handle),
    normalizeHeartBadgeHandle(session.displayId),
    normalizeHeartBadgeHandle(session.memberRef),
  ].filter(Boolean);

  for (const cand of candidates) {
    for (const allowed of allowlist) {
      if (timingSafeEqual(cand, allowed)) return true;
    }
  }
  return false;
}

export async function resolveAdminAuthorization(session, env, { fetchImpl = fetch } = {}) {
  const baseHandle = extractHandleFromClaims(session);
  if (!session || typeof session !== 'object' || session.method === 'test_pass') {
    return { isAdmin: false, handle: baseHandle };
  }
  const allowlist = parseAdminHeartBadgeUsers(env);
  if (!allowlist.length) {
    return { isAdmin: false, handle: baseHandle };
  }

  const pickFriendlyHandle = (candidate) => {
    if (candidate && !/^hb-[fl]-/i.test(candidate)) return candidate;
    if (baseHandle && !/^hb-[fl]-/i.test(baseHandle)) return baseHandle;
    return candidate || baseHandle;
  };

  if (isHeartBadgeAdmin(session, env)) {
    let enriched = baseHandle;
    if (env?.DB && session.memberRef && (!baseHandle || /^hb-[fl]-/i.test(baseHandle))) {
      try {
        const cached = await env.DB
          .prepare('SELECT handle FROM ambassador_members WHERE member_ref = ? LIMIT 1')
          .bind(session.memberRef)
          .first();
        if (cached?.handle) enriched = pickFriendlyHandle(cached.handle);
      } catch {}
    }
    return { isAdmin: true, handle: enriched };
  }

  const memberRef = typeof session.memberRef === 'string' ? session.memberRef.trim() : '';
  if (!memberRef || !env?.DB) {
    return { isAdmin: false, handle: baseHandle };
  }

  const allowSet = new Set(allowlist);
  try {
    const cached = await env.DB
      .prepare('SELECT handle, hb_referral_code, display_id FROM ambassador_members WHERE member_ref = ? LIMIT 1')
      .bind(memberRef)
      .first();
    if (cached) {
      const cachedCandidates = [
        normalizeHeartBadgeHandle(cached.handle),
        normalizeHeartBadgeHandle(cached.hb_referral_code),
        normalizeHeartBadgeHandle(cached.display_id),
      ].filter(Boolean);
      if (cachedCandidates.some((c) => allowSet.has(c))) {
        return { isAdmin: true, handle: pickFriendlyHandle(cached.handle || cached.display_id) };
      }
    }
  } catch {}

  const rpKey = typeof env?.HEARTBADGE_RP_KEY === 'string' ? env.HEARTBADGE_RP_KEY.trim() : '';
  if (!rpKey) {
    return { isAdmin: false, handle: baseHandle };
  }

  const apiBase = (typeof env?.HEARTBADGE_API_BASE === 'string' && env.HEARTBADGE_API_BASE.trim()
    ? env.HEARTBADGE_API_BASE.trim()
    : 'https://heartbadge.com'
  ).replace(/\/+$/g, '');

  // Resolve allowlisted HeartBadge usernames/referral codes dynamically and cache memberRef <-> handle
  for (const entry of allowlist) {
    if (entry.startsWith('mr_') || /^hb-[fl]-/i.test(entry)) continue;
    try {
      const res = await fetchImpl(`${apiBase}/api/rp/heartcode/resolve-referrer`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${rpKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ input: entry }),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      if (!data?.found || !data?.memberRef) continue;
      const resolvedHandle = data.username || data.displayId || entry;
      try {
        await env.DB
          .prepare(
            `INSERT INTO ambassador_members (member_ref, referral_code, handle, hb_referral_code, display_id)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(member_ref) DO UPDATE SET
               handle = COALESCE(excluded.handle, ambassador_members.handle),
               hb_referral_code = COALESCE(excluded.hb_referral_code, ambassador_members.hb_referral_code),
               display_id = COALESCE(excluded.display_id, ambassador_members.display_id)`
          )
          .bind(
            data.memberRef,
            crypto.randomUUID().replaceAll('-', ''),
            resolvedHandle,
            data.referralCode || null,
            data.displayId || null
          )
          .run();
      } catch {}
      if (timingSafeEqual(memberRef, String(data.memberRef).trim())) {
        return { isAdmin: true, handle: pickFriendlyHandle(resolvedHandle) };
      }
    } catch {}
  }

  return { isAdmin: false, handle: baseHandle };
}

export async function deriveCookieSecret(env) {
  const explicit = typeof env?.HEARTBADGE_SESSION_SECRET === 'string' ? env.HEARTBADGE_SESSION_SECRET.trim() : '';
  if (explicit) return explicit;
  const seed =
    (typeof env?.HEARTBADGE_OIDC_CLIENT_SECRET === 'string' && env.HEARTBADGE_OIDC_CLIENT_SECRET.trim()) ||
    (typeof env?.HEARTBADGE_RP_KEY === 'string' && env.HEARTBADGE_RP_KEY.trim()) ||
    '';
  if (!seed) return '';
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`steadwell.shop.cookie.key.v1::${seed}`));
  return base64UrlEncode(new Uint8Array(digest));
}

export async function signEnvelope(payload, secret) {
  const body = base64UrlEncode(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyEnvelope(token, secret) {
  if (typeof token !== 'string' || !token.includes('.') || !secret) return null;
  const dot = token.indexOf('.');
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig || sig.includes('.')) return null;
  try {
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expected = base64UrlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body))));
    if (!timingSafeEqual(sig, expected)) return null;
    const parsed = JSON.parse(dec.decode(base64UrlDecode(body)));
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp === 'number' && Math.floor(Date.now() / 1000) >= parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function verifyEd25519IdToken(jwt, jwks, expected) {
  if (typeof jwt !== 'string') throw new Error('missing_id_token');
  const parts = jwt.split('.');
  if (parts.length !== 3) throw new Error('malformed_jwt');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(dec.decode(base64UrlDecode(headerB64)));
  const payload = JSON.parse(dec.decode(base64UrlDecode(payloadB64)));

  if (header.alg !== 'EdDSA') throw new Error('unsupported_alg');
  const keys = Array.isArray(jwks?.keys) ? jwks.keys : [];
  const jwk = keys.find(
    (k) => k.kty === 'OKP' && k.crv === 'Ed25519' && (!header.kid || !k.kid || k.kid === header.kid)
  );
  if (!jwk) throw new Error('matching_jwk_not_found');

  const publicKey = await crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['verify']);
  const verified = await crypto.subtle.verify(
    'Ed25519',
    publicKey,
    base64UrlDecode(sigB64),
    enc.encode(`${headerB64}.${payloadB64}`)
  );
  if (!verified) throw new Error('invalid_signature');

  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== expected.issuer) throw new Error('issuer_mismatch');
  const audMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(expected.audience)
    : payload.aud === expected.audience;
  if (!audMatches) throw new Error('audience_mismatch');
  if (typeof payload.exp !== 'number' || now >= payload.exp + 30) throw new Error('token_expired');
  if (typeof payload.iat === 'number' && payload.iat > now + 60) throw new Error('token_from_future');
  if (!timingSafeEqual(String(payload.nonce || ''), String(expected.nonce || ''))) {
    throw new Error('nonce_mismatch');
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) throw new Error('missing_sub');

  return payload;
}

// ── WebAuthn Level 3 (Zero-Dep CBOR / COSE / ES256 & RS256) ──────────────────

function decodeCbor(data) {
  let offset = 0;
  const readByte = () => {
    if (offset >= data.length) throw new Error('cbor_eof');
    return data[offset++];
  };
  const readBytes = (n) => {
    if (offset + n > data.length) throw new Error('cbor_eof');
    const slice = data.slice(offset, offset + n);
    offset += n;
    return slice;
  };
  const readLen = (ai) => {
    if (ai < 24) return ai;
    if (ai === 24) return readByte();
    if (ai === 25) {
      const b = readBytes(2);
      return (b[0] << 8) | b[1];
    }
    if (ai === 26) {
      const b = readBytes(4);
      return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
    }
    throw new Error(`cbor_len_${ai}`);
  };
  const decode = () => {
    const initial = readByte();
    const major = initial >> 5;
    const ai = initial & 0x1f;
    if (major === 0) return readLen(ai);
    if (major === 1) return -1 - readLen(ai);
    if (major === 2) return readBytes(readLen(ai));
    if (major === 3) return dec.decode(readBytes(readLen(ai)));
    if (major === 4) {
      const n = readLen(ai);
      const arr = [];
      for (let i = 0; i < n; i += 1) arr.push(decode());
      return arr;
    }
    if (major === 5) {
      const n = readLen(ai);
      const map = new Map();
      for (let i = 0; i < n; i += 1) {
        const k = decode();
        const v = decode();
        map.set(k, v);
      }
      return map;
    }
    if (major === 7) {
      if (ai === 20) return false;
      if (ai === 21) return true;
      if (ai === 22) return null;
      throw new Error(`cbor_simple_${ai}`);
    }
    throw new Error(`cbor_major_${major}`);
  };
  return decode();
}

async function importCosePublicKey(coseMap) {
  const kty = coseMap.get(1);
  const alg = coseMap.get(3);

  if (kty === 2 && alg === COSE_ALG_ES256) {
    const crv = coseMap.get(-1);
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (crv !== 1 || !(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) {
      throw new Error('webauthn_invalid_ec2_key');
    }
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: base64UrlEncode(x), y: base64UrlEncode(y) },
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['verify']
    );
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', key));
    return { algorithm: COSE_ALG_ES256, spkiBase64: bytesToBase64(spki) };
  }

  if (kty === 3 && alg === COSE_ALG_RS256) {
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!(n instanceof Uint8Array) || !(e instanceof Uint8Array)) {
      throw new Error('webauthn_invalid_rsa_key');
    }
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: base64UrlEncode(n), e: base64UrlEncode(e) },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      true,
      ['verify']
    );
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', key));
    return { algorithm: COSE_ALG_RS256, spkiBase64: bytesToBase64(spki) };
  }

  throw new Error(`webauthn_unsupported_alg_${alg}`);
}

function parseAuthenticatorData(data) {
  if (!(data instanceof Uint8Array) || data.length < 37) throw new Error('webauthn_authdata_short');
  const rpIdHash = data.slice(0, 32);
  const flags = data[32];
  const signCount = new DataView(data.buffer, data.byteOffset + 33, 4).getUint32(0, false);
  const out = { rpIdHash, flags, signCount, attestedCredentialData: null };
  if (flags & 0x40) {
    if (data.length < 55) throw new Error('webauthn_attested_short');
    const credIdLen = new DataView(data.buffer, data.byteOffset + 53, 2).getUint16(0, false);
    if (data.length < 55 + credIdLen) throw new Error('webauthn_cred_id_bounds');
    const credentialId = data.slice(55, 55 + credIdLen);
    const coseMap = decodeCbor(data.slice(55 + credIdLen));
    if (!(coseMap instanceof Map)) throw new Error('webauthn_cose_not_map');
    out.attestedCredentialData = { credentialId, coseMap };
  }
  return out;
}

function normalizeEcInt(bytes, targetLen) {
  if (bytes.length === targetLen) return bytes;
  if (bytes.length > targetLen) return bytes.slice(bytes.length - targetLen);
  const padded = new Uint8Array(targetLen);
  padded.set(bytes, targetLen - bytes.length);
  return padded;
}

function derToRawEcdsaSignature(der) {
  if (der[0] !== 0x30) throw new Error('webauthn_invalid_der');
  let offset = 2;
  if (der[1] & 0x80) offset += der[1] & 0x7f;
  if (der[offset] !== 0x02) throw new Error('webauthn_invalid_der_r');
  offset += 1;
  const rLen = der[offset++];
  const r = normalizeEcInt(der.slice(offset, offset + rLen), 32);
  offset += rLen;
  if (der[offset] !== 0x02) throw new Error('webauthn_invalid_der_s');
  offset += 1;
  const sLen = der[offset++];
  const s = normalizeEcInt(der.slice(offset, offset + sLen), 32);
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

export async function verifyWebAuthnRegistration({ response, expectedChallenge, expectedOrigin, expectedRpId }) {
  if (!response || response.type !== 'public-key' || !response.response) throw new Error('webauthn_invalid_credential');
  const clientDataBytes = base64UrlDecode(response.response.clientDataJSON);
  const clientData = JSON.parse(dec.decode(clientDataBytes));
  if (clientData.type !== 'webauthn.create') throw new Error('webauthn_type_mismatch');
  if (!timingSafeEqual(String(clientData.challenge || ''), expectedChallenge)) throw new Error('webauthn_challenge_mismatch');
  if (clientData.origin !== expectedOrigin) throw new Error('webauthn_origin_mismatch');
  if (clientData.crossOrigin === true) throw new Error('webauthn_cross_origin');

  const attestation = decodeCbor(base64UrlDecode(response.response.attestationObject));
  if (!(attestation instanceof Map)) throw new Error('webauthn_attestation_invalid');
  const parsed = parseAuthenticatorData(attestation.get('authData'));
  const expectedRpIdHash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(expectedRpId)));
  if (!constantTimeBytesEqual(parsed.rpIdHash, expectedRpIdHash)) throw new Error('webauthn_rpid_mismatch');
  if (!(parsed.flags & 0x01)) throw new Error('webauthn_up_required');
  if (!(parsed.flags & 0x04)) throw new Error('webauthn_uv_required');
  if (!parsed.attestedCredentialData) throw new Error('webauthn_missing_attested_cred');

  const credentialId = base64UrlEncode(parsed.attestedCredentialData.credentialId);
  if (response.id !== credentialId || response.rawId !== credentialId) throw new Error('webauthn_cred_id_mismatch');
  const { algorithm, spkiBase64 } = await importCosePublicKey(parsed.attestedCredentialData.coseMap);
  return {
    credentialId,
    publicKeySpki: spkiBase64,
    algorithm,
    signCount: parsed.signCount,
    transports: Array.isArray(response.response.transports) ? response.response.transports.slice(0, 6) : [],
  };
}

export async function verifyWebAuthnAuthentication({
  response,
  expectedChallenge,
  expectedOrigin,
  expectedRpId,
  storedPublicKeySpki,
  storedAlgorithm,
  storedSignCount,
}) {
  if (!response || response.type !== 'public-key' || response.rawId !== response.id || !response.response) {
    throw new Error('webauthn_invalid_assertion');
  }
  const clientDataBytes = base64UrlDecode(response.response.clientDataJSON);
  const clientData = JSON.parse(dec.decode(clientDataBytes));
  if (clientData.type !== 'webauthn.get') throw new Error('webauthn_type_mismatch');
  if (!timingSafeEqual(String(clientData.challenge || ''), expectedChallenge)) throw new Error('webauthn_challenge_mismatch');
  if (clientData.origin !== expectedOrigin) throw new Error('webauthn_origin_mismatch');
  if (clientData.crossOrigin === true) throw new Error('webauthn_cross_origin');

  const authDataBytes = base64UrlDecode(response.response.authenticatorData);
  const parsed = parseAuthenticatorData(authDataBytes);
  const expectedRpIdHash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(expectedRpId)));
  if (!constantTimeBytesEqual(parsed.rpIdHash, expectedRpIdHash)) throw new Error('webauthn_rpid_mismatch');
  if (!(parsed.flags & 0x01)) throw new Error('webauthn_up_required');
  if (!(parsed.flags & 0x04)) throw new Error('webauthn_uv_required');
  if (storedSignCount > 0 && parsed.signCount > 0 && parsed.signCount <= storedSignCount) {
    throw new Error('webauthn_sign_count_regression');
  }

  const clientDataHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataBytes));
  const signedData = new Uint8Array(authDataBytes.length + clientDataHash.length);
  signedData.set(authDataBytes, 0);
  signedData.set(clientDataHash, authDataBytes.length);

  const sigBytes = base64UrlDecode(response.response.signature);
  const spkiBytes = base64ToBytes(storedPublicKeySpki);

  let key;
  let verifyAlg;
  let sigForVerify = sigBytes;
  if (storedAlgorithm === COSE_ALG_ES256) {
    key = await crypto.subtle.importKey('spki', spkiBytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    verifyAlg = { name: 'ECDSA', hash: 'SHA-256' };
    sigForVerify = derToRawEcdsaSignature(sigBytes);
  } else if (storedAlgorithm === COSE_ALG_RS256) {
    key = await crypto.subtle.importKey('spki', spkiBytes, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    verifyAlg = { name: 'RSASSA-PKCS1-v1_5' };
  } else {
    throw new Error('webauthn_unsupported_stored_alg');
  }

  const valid = await crypto.subtle.verify(verifyAlg, key, sigForVerify, signedData);
  if (!valid) throw new Error('webauthn_bad_signature');
  return { credentialId: response.id, newSignCount: parsed.signCount };
}

// ── Cookies & Config ─────────────────────────────────────────────────────────

export function isHttpsRequest(request) {
  return new URL(request.url).protocol === 'https:';
}

export function cookieNames(request) {
  const https = isHttpsRequest(request);
  return {
    https,
    session: https ? '__Host-steadwell_hb' : 'steadwell_hb',
    oidcTx: https ? '__Host-steadwell_oidc_tx' : 'steadwell_oidc_tx',
  };
}

export function parseCookies(request) {
  const header = request.headers.get('Cookie') || '';
  const map = Object.create(null);
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      map[key] = decodeURIComponent(val);
    } catch {
      map[key] = val;
    }
  }
  return map;
}

export function serializeCookie(name, value, { maxAgeSec, https }) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
  ];
  if (https) attrs.push('Secure');
  return attrs.join('; ');
}

export function clearCookie(name, https) {
  const attrs = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (https) attrs.push('Secure');
  return attrs.join('; ');
}

export function sanitizeNextPath(raw, fallback = '/') {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || !s.startsWith('/') || s.startsWith('//') || /^\/\\/.test(s)) return fallback;
  return s.slice(0, 200);
}

export function getHeartBadgeConfig(env, request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const rpIdHost = url.hostname.toLowerCase();
  const apiBase = (typeof env?.HEARTBADGE_API_BASE === 'string' && env.HEARTBADGE_API_BASE.trim()
    ? env.HEARTBADGE_API_BASE.trim()
    : 'https://heartbadge.com'
  ).replace(/\/+$/g, '');
  const rpKey = typeof env?.HEARTBADGE_RP_KEY === 'string' ? env.HEARTBADGE_RP_KEY.trim() : '';
  const rpId = typeof env?.HEARTBADGE_RP_ID === 'string' && env.HEARTBADGE_RP_ID.trim()
    ? env.HEARTBADGE_RP_ID.trim()
    : 'steadwell-shop';
  const oidcClientId = typeof env?.HEARTBADGE_OIDC_CLIENT_ID === 'string' ? env.HEARTBADGE_OIDC_CLIENT_ID.trim() : '';
  const oidcClientSecret = typeof env?.HEARTBADGE_OIDC_CLIENT_SECRET === 'string' ? env.HEARTBADGE_OIDC_CLIENT_SECRET.trim() : '';
  const oidcRedirectUri =
    (typeof env?.HEARTBADGE_OIDC_REDIRECT_URI === 'string' && env.HEARTBADGE_OIDC_REDIRECT_URI.trim()) ||
    `${origin}/api/heartbadge/oidc/callback`;
  const testCodes =
    typeof env?.HEARTBADGE_TEST_CODES === 'string'
      ? env.HEARTBADGE_TEST_CODES.split(',')
          .map((c) => normalizeHeartCode(c))
          .filter((c) => c.length === 8)
      : [];
  const adminUsers = parseAdminHeartBadgeUsers(env);

  return {
    origin,
    webauthnRpId: rpIdHost,
    apiBase,
    rpKey,
    rpId,
    heartcodeEnabled: Boolean(rpKey || testCodes.length > 0),
    passkeysEnabled: Boolean(env?.DB && rpKey),
    oidcClientId,
    oidcClientSecret,
    oidcRedirectUri,
    oidcEnabled: Boolean(oidcClientId && oidcClientSecret),
    testCodes,
    adminUsers,
    anyLaneEnabled: Boolean(rpKey || (oidcClientId && oidcClientSecret) || testCodes.length > 0),
  };
}

export function matchesConfiguredTestCode(cfg, code) {
  const norm = normalizeHeartCode(code);
  if (!norm || !cfg.testCodes.length) return null;
  for (const allowed of cfg.testCodes) {
    if (timingSafeEqual(norm, allowed)) return allowed;
  }
  return null;
}

export function sanitizeSessionForClient(session, env, methodOverride = null, adminOverride = null) {
  if (!session) return null;
  const method = methodOverride || session.method || 'heartcode';
  const handle = adminOverride?.handle || extractHandleFromClaims(session);
  const full = { ...session, method, handle };
  const isAdmin = typeof adminOverride?.isAdmin === 'boolean' ? adminOverride.isAdmin : isHeartBadgeAdmin(full, env);
  return {
    method,
    memberRef: session.memberRef || null,
    displayId: session.displayId || handle || null,
    handle,
    badgeTier: session.badgeTier || null,
    founder: Boolean(session.founder),
    group: session.group ?? null,
    passkeyCount: typeof session.passkeyCount === 'number' ? session.passkeyCount : null,
    expiresAt: session.expiresAt || null,
    isAdmin,
  };
}

export async function sanitizeSessionForClientAsync(session, env, methodOverride = null, { fetchImpl = fetch } = {}) {
  if (!session) return null;
  const method = methodOverride || session.method || 'heartcode';
  const full = { ...session, method, handle: extractHandleFromClaims(session) };
  const auth = await resolveAdminAuthorization(full, env, { fetchImpl });
  return sanitizeSessionForClient(session, env, methodOverride, auth);
}

export async function callHeartCodeRp(cfg, path, { method = 'POST', body = null, query = null, fetchImpl = fetch } = {}) {
  const url = new URL(`${cfg.apiBase}${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const init = {
    method,
    headers: {
      Authorization: `Bearer ${cfg.rpKey}`,
      Accept: 'application/json',
    },
  };
  if (body !== null) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const upstream = await fetchImpl(url.toString(), init);
  const data = await upstream.json().catch(() => ({}));
  return { status: upstream.status, ok: upstream.ok, data };
}

export async function fetchOidcDiscovery(apiBase, fetchImpl = fetch) {
  const url = `${apiBase}/.well-known/openid-configuration`;
  if (discoveryCache.url === url && discoveryCache.data && Date.now() < discoveryCache.expiresAt) {
    return discoveryCache.data;
  }
  const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`oidc_discovery_failed_${res.status}`);
  const data = await res.json();
  if (!data?.issuer || !data?.authorization_endpoint || !data?.token_endpoint || !data?.jwks_uri) {
    throw new Error('oidc_discovery_incomplete');
  }
  discoveryCache = { url, data, expiresAt: Date.now() + DISCOVERY_CACHE_TTL_MS };
  return data;
}

export async function fetchJwks(jwksUri, fetchImpl = fetch) {
  if (jwksCache.url === jwksUri && jwksCache.data && Date.now() < jwksCache.expiresAt) {
    return jwksCache.data;
  }
  const res = await fetchImpl(jwksUri, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`jwks_fetch_failed_${res.status}`);
  const data = await res.json();
  jwksCache = { url: jwksUri, data, expiresAt: Date.now() + JWKS_CACHE_TTL_MS };
  return data;
}

export async function mintHeartCodeSessionCookie(request, env, sessionClaims) {
  const secret = await deriveCookieSecret(env);
  const names = cookieNames(request);
  const expMs = Date.parse(sessionClaims.expiresAt || '');
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = Number.isFinite(expMs) ? Math.floor(expMs / 1000) : nowSec + 3600 * 8;
  const ttlSec = Math.max(60, Math.min(86400 * 7, expSec - nowSec));
  const handle = extractHandleFromClaims(sessionClaims);

  const signed = await signEnvelope(
    {
      v: 1,
      method: 'heartcode',
      sessionToken: sessionClaims.sessionToken || null,
      memberRef: sessionClaims.memberRef,
      displayId: sessionClaims.displayId ?? handle,
      handle,
      badgeTier: sessionClaims.badgeTier ?? null,
      founder: Boolean(sessionClaims.founder),
      group: sessionClaims.group ?? null,
      expiresAt: sessionClaims.expiresAt || new Date(expSec * 1000).toISOString(),
      exp: expSec,
    },
    secret
  );
  return ['Set-Cookie', serializeCookie(names.session, signed, { maxAgeSec: ttlSec, https: names.https })];
}

export async function mintPasskeySessionCookie(request, env, sessionClaims, passkeyCount = 0) {
  const secret = await deriveCookieSecret(env);
  const names = cookieNames(request);
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + PASSKEY_SESSION_TTL_SEC;
  const expiresAt = new Date(expSec * 1000).toISOString();
  const handle = extractHandleFromClaims(sessionClaims);

  const signed = await signEnvelope(
    {
      v: 1,
      method: 'passkey',
      memberRef: sessionClaims.memberRef,
      displayId: sessionClaims.displayId ?? handle,
      handle,
      badgeTier: sessionClaims.badgeTier ?? null,
      founder: Boolean(sessionClaims.founder),
      group: sessionClaims.group ?? null,
      passkeyCount,
      expiresAt,
      exp: expSec,
    },
    secret
  );
  return ['Set-Cookie', serializeCookie(names.session, signed, { maxAgeSec: PASSKEY_SESSION_TTL_SEC, https: names.https })];
}

export async function mintOidcSessionCookie(request, env, claims) {
  const secret = await deriveCookieSecret(env);
  const names = cookieNames(request);
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + OIDC_SESSION_TTL_SEC;
  const expiresAt = new Date(expSec * 1000).toISOString();
  const handle = extractHandleFromClaims(claims);
  const shortSub = String(claims.sub || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase();
  const payload = {
    v: 1,
    method: 'oidc',
    memberRef: claims.sub,
    displayId: handle || `PULSE-${shortSub}`,
    handle,
    badgeTier: claims.badge_tier || claims.badgeTier || 'full',
    founder: Boolean(claims.founder),
    group: claims.group ?? null,
    expiresAt,
    exp: expSec,
  };
  const signed = await signEnvelope(payload, secret);
  return {
    payload,
    cookieHeader: ['Set-Cookie', serializeCookie(names.session, signed, { maxAgeSec: OIDC_SESSION_TTL_SEC, https: names.https })],
  };
}

export async function mintTestPassSessionCookie(request, env, matchedCode) {
  const secret = await deriveCookieSecret(env);
  const names = cookieNames(request);
  const ttlSec = 7200;
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ttlSec;
  const expiresAt = new Date(expSec * 1000).toISOString();
  const payload = {
    v: 1,
    method: 'test_pass',
    testCode: matchedCode,
    memberRef: `test_${matchedCode.toLowerCase()}`,
    displayId: 'TEST-PASS',
    handle: 'test-pass',
    badgeTier: 'full',
    founder: false,
    group: null,
    expiresAt,
    exp: expSec,
  };
  const signed = await signEnvelope(payload, secret);
  return {
    payload,
    cookieHeader: ['Set-Cookie', serializeCookie(names.session, signed, { maxAgeSec: ttlSec, https: names.https })],
  };
}

// ── Session Verification (shared across /api/heartbadge/*, /api/member/*, /api/admin/*) ──

export async function readHeartBadgeSession(request, env, { liveCheck = false, fetchImpl = fetch } = {}) {
  const cfg = getHeartBadgeConfig(env, request);
  const secret = await deriveCookieSecret(env);
  const names = cookieNames(request);
  const cookies = parseCookies(request);
  const raw = cookies[names.session];

  if (!raw || !secret) {
    return { connected: false, session: null, envelope: null, cookieHeader: null, reason: 'not_connected', cfg };
  }

  const envelope = await verifyEnvelope(raw, secret);
  if (!envelope || !envelope.memberRef) {
    return {
      connected: false,
      session: null,
      envelope: null,
      cookieHeader: ['Set-Cookie', clearCookie(names.session, names.https)],
      reason: 'expired',
      cfg,
    };
  }

  if (envelope.method === 'test_pass') {
    if (matchesConfiguredTestCode(cfg, envelope.testCode || '')) {
      return {
        connected: true,
        session: sanitizeSessionForClient(envelope, env, 'test_pass'),
        envelope,
        cookieHeader: null,
        reason: null,
        cfg,
      };
    }
    return {
      connected: false,
      session: null,
      envelope: null,
      cookieHeader: ['Set-Cookie', clearCookie(names.session, names.https)],
      reason: 'revoked',
      cfg,
    };
  }

  if (liveCheck && cfg.rpKey) {
    if (envelope.method === 'passkey') {
      try {
        const check = await callHeartCodeRp(cfg, '/api/rp/heartcode/member-check', {
          method: 'POST',
          body: { memberRef: envelope.memberRef, consumeRace: false },
          fetchImpl,
        });
        if (check.ok && check.data?.ok && check.data.valid && check.data.session) {
          const merged = {
            ...check.data.session,
            passkeyCount: check.data.passkeyCount ?? envelope.passkeyCount ?? 0,
          };
          const refreshed = await mintPasskeySessionCookie(request, env, merged, merged.passkeyCount);
          return {
            connected: true,
            session: await sanitizeSessionForClientAsync(merged, env, 'passkey', { fetchImpl }),
            envelope: merged,
            cookieHeader: refreshed,
            reason: null,
            cfg,
          };
        }
        return {
          connected: false,
          session: null,
          envelope: null,
          cookieHeader: ['Set-Cookie', clearCookie(names.session, names.https)],
          reason: check.data?.reason || 'disconnected',
          cfg,
        };
      } catch {
        // Upstream unreachable: degrade gracefully for already-verified signed cookie
      }
    } else if (envelope.method === 'heartcode' && envelope.sessionToken) {
      try {
        const check = await callHeartCodeRp(cfg, '/api/rp/heartcode/session-check', {
          method: 'POST',
          body: { sessionToken: envelope.sessionToken, consumeRace: false },
          fetchImpl,
        });
        if (check.ok && check.data?.ok && check.data.valid && check.data.session) {
          const refreshed = await mintHeartCodeSessionCookie(request, env, check.data.session);
          return {
            connected: true,
            session: await sanitizeSessionForClientAsync(check.data.session, env, 'heartcode', { fetchImpl }),
            envelope: check.data.session,
            cookieHeader: refreshed,
            reason: null,
            cfg,
          };
        }
        return {
          connected: false,
          session: null,
          envelope: null,
          cookieHeader: ['Set-Cookie', clearCookie(names.session, names.https)],
          reason: check.data?.reason || 'expired',
          cfg,
        };
      } catch {
        // Degrade gracefully on transient upstream outage
      }
    } else if (envelope.method === 'oidc' && envelope.memberRef) {
      try {
        const check = await callHeartCodeRp(cfg, '/api/rp/heartcode/member-check', {
          method: 'POST',
          body: { memberRef: envelope.memberRef, consumeRace: false },
          fetchImpl,
        });
        if (check.ok && check.data?.ok && check.data.valid === false && check.data.reason === 'disconnected') {
          return {
            connected: false,
            session: null,
            envelope: null,
            cookieHeader: ['Set-Cookie', clearCookie(names.session, names.https)],
            reason: 'disconnected',
            cfg,
          };
        }
      } catch {}
    }
  }

  return {
    connected: true,
    session: await sanitizeSessionForClientAsync(envelope, env, envelope.method, { fetchImpl }),
    envelope,
    cookieHeader: null,
    reason: null,
    cfg,
  };
}

// ── Passkey D1 Helpers (using existing env.DB) ───────────────────────────────

export async function issueChallenge(db, { kind, memberRef = null }) {
  const challenge = randomToken(32);
  const challengeHash = await sha256Hex(challenge);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SEC * 1000).toISOString();
  await db
    .prepare(`INSERT INTO webauthn_challenges (challenge_hash, kind, member_ref, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(challengeHash, kind, memberRef, expiresAt)
    .run();
  await db
    .prepare(`DELETE FROM webauthn_challenges WHERE expires_at < ?`)
    .bind(new Date().toISOString())
    .run()
    .catch(() => undefined);
  return challenge;
}

export async function consumeChallenge(db, { challenge, kind, memberRef = null }) {
  const challengeHash = await sha256Hex(challenge);
  const row = await db
    .prepare(`SELECT * FROM webauthn_challenges WHERE challenge_hash = ? AND kind = ? LIMIT 1`)
    .bind(challengeHash, kind)
    .first();
  if (!row) return false;
  await db.prepare(`DELETE FROM webauthn_challenges WHERE challenge_hash = ?`).bind(challengeHash).run();
  if (Date.now() >= Date.parse(row.expires_at)) return false;
  if (memberRef && row.member_ref && row.member_ref !== memberRef) return false;
  return true;
}

export async function listMemberPasskeys(db, memberRef) {
  try {
    const rows = await db
      .prepare(
        `SELECT credential_id, device_label, created_at, last_used_at
         FROM member_passkeys WHERE member_ref = ? ORDER BY created_at DESC`
      )
      .bind(memberRef)
      .all();
    return (rows.results || []).map((r) => ({
      id: r.credential_id,
      deviceLabel: r.device_label,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
    }));
  } catch {
    return [];
  }
}

export function buildRegistrationOptions({ cfg, memberRef, displayId, challenge, excludeIds = [] }) {
  return {
    rp: { id: cfg.webauthnRpId, name: 'Steadwell Shop' },
    user: {
      id: base64UrlEncode(enc.encode(memberRef)),
      name: displayId || memberRef,
      displayName: displayId ? `Steadwell Shop · ${displayId}` : 'Steadwell Member',
    },
    challenge,
    pubKeyCredParams: [
      { type: 'public-key', alg: COSE_ALG_ES256 },
      { type: 'public-key', alg: COSE_ALG_RS256 },
    ],
    timeout: 300000,
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'required',
    },
    attestation: 'none',
    excludeCredentials: excludeIds.map((id) => ({ type: 'public-key', id })),
  };
}
