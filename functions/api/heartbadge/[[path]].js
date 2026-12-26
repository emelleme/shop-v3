// Cloudflare Pages Functions catch-all router for /api/heartbadge/*
// Implements QR Pair, 8-char HeartCode redeem, Proof of Pulse OIDC, and shop-scoped WebAuthn passkeys.

import {
  buildRegistrationOptions,
  callHeartCodeRp,
  clearCookie,
  consumeChallenge,
  cookieNames,
  deriveCookieSecret,
  fetchJwks,
  fetchOidcDiscovery,
  formatHeartCode,
  getHeartBadgeConfig,
  isWellFormedHeartCode,
  issueChallenge,
  listMemberPasskeys,
  matchesConfiguredTestCode,
  mintHeartCodeSessionCookie,
  mintOidcSessionCookie,
  mintPasskeySessionCookie,
  mintTestPassSessionCookie,
  parseCookies,
  randomToken,
  readHeartBadgeSession,
  sanitizeNextPath,
  sanitizeSessionForClient,
  sanitizeSessionForClientAsync,
  serializeCookie,
  sha256Base64Url,
  signEnvelope,
  timingSafeEqual,
  verifyEd25519IdToken,
  verifyEnvelope,
  verifyWebAuthnAuthentication,
  verifyWebAuthnRegistration,
} from '../../_lib/heartbadge.mjs';

const OIDC_TX_TTL_SEC = 300;

function jsonResponse(data, status = 200, extraHeaders = null) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of extraHeaders) headers.append(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function redirectResponse(location, extraHeaders = null) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of extraHeaders) headers.append(k, v);
  }
  return new Response(null, { status: 302, headers });
}

async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text || text.length > 32768) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export async function handleHeartBadgeRequest({ request, env, subPath = '', fetchImpl = fetch }) {
  const method = request.method.toUpperCase();
  const path = String(subPath || '').replace(/^\/+|\/+$/g, '');
  const cfg = getHeartBadgeConfig(env, request);

  // GET /api/heartbadge/status
  if (method === 'GET' && path === 'status') {
    const result = await readHeartBadgeSession(request, env, { liveCheck: true, fetchImpl });
    const extra = result.cookieHeader ? [result.cookieHeader] : null;
    return jsonResponse(
      {
        ok: true,
        connected: result.connected,
        session: result.session,
        reason: result.reason,
        capabilities: {
          heartcodeEnabled: cfg.heartcodeEnabled,
          passkeysEnabled: cfg.passkeysEnabled,
          oidcEnabled: cfg.oidcEnabled,
          heartbadgeOrigin: cfg.apiBase,
          rpId: cfg.rpId,
        },
      },
      200,
      extra
    );
  }

  // GET /api/heartbadge/health
  if (method === 'GET' && path === 'health') {
    const checks = {
      heartcodeRpKey: { configured: Boolean(cfg.rpKey), accepted: null },
      sessionSecret: { configured: Boolean(await deriveCookieSecret(env)) },
      db: { configured: Boolean(env?.DB), reachable: null },
      oidc: { configured: cfg.oidcEnabled },
      testCodes: { count: cfg.testCodes.length },
      adminUsersCount: cfg.adminUsers.length,
      heartbadgeUpstream: { origin: cfg.apiBase, reachable: null },
    };
    if (cfg.rpKey) {
      try {
        const probe = await callHeartCodeRp(cfg, '/api/rp/heartcode/session-check', {
          method: 'POST',
          body: { sessionToken: 'hcs_health_probe_not_a_real_session', consumeRace: false },
          fetchImpl,
        });
        checks.heartbadgeUpstream.reachable = probe.status !== 0 && probe.status < 500;
        checks.heartcodeRpKey.accepted = probe.status !== 401;
      } catch {
        checks.heartbadgeUpstream.reachable = false;
      }
    }
    if (env?.DB) {
      try {
        await env.DB.prepare('SELECT 1 AS ok').first();
        checks.db.reachable = true;
      } catch {
        checks.db.reachable = false;
      }
    }
    const ready = checks.sessionSecret.configured && (checks.heartcodeRpKey.accepted === true || checks.oidc.configured || checks.testCodes.count > 0);
    return jsonResponse({
      ok: true,
      service: 'steadwell-shop-heartbadge',
      ready,
      lanes: {
        qrPair: checks.heartcodeRpKey.accepted === true,
        heartcodePass: checks.heartcodeRpKey.accepted === true,
        passkey: checks.db.reachable === true && checks.heartcodeRpKey.accepted === true,
        oidc: checks.oidc.configured,
        testPass: checks.testCodes.count > 0,
      },
      checks,
      checkedAt: new Date().toISOString(),
    });
  }

  // POST /api/heartbadge/pair/start
  if (method === 'POST' && path === 'pair/start') {
    if (!cfg.rpKey) {
      return jsonResponse({ ok: false, reason: 'not_configured', error: 'HeartBadge QR pairing is not configured yet. Add HEARTBADGE_RP_KEY in Cloudflare Pages.' }, 503);
    }
    const body = await readJsonBody(request);
    const fingerprint = typeof body.fingerprint === 'string' ? body.fingerprint.trim().slice(0, 128) : '';
    if (!fingerprint) return jsonResponse({ ok: false, error: 'fingerprint is required.' }, 400);
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 80) : 'Steadwell Shop';
    const upstream = await callHeartCodeRp(cfg, '/api/rp/heartcode/pair/start', {
      method: 'POST',
      body: { fingerprint, label },
      fetchImpl,
    });
    return jsonResponse(upstream.data, upstream.status);
  }

  // GET /api/heartbadge/pair/poll
  if (method === 'GET' && path === 'pair/poll') {
    if (!cfg.rpKey) {
      return jsonResponse({ ok: false, reason: 'not_configured', error: 'HeartBadge QR pairing is not configured yet.' }, 503);
    }
    const url = new URL(request.url);
    const claimId = (url.searchParams.get('claimId') || '').trim();
    const fingerprint = (url.searchParams.get('fingerprint') || '').trim();
    const code = (url.searchParams.get('code') || '').trim();
    if (!claimId || !fingerprint || !code) {
      return jsonResponse({ ok: false, error: 'claimId, fingerprint, and code are required.' }, 400);
    }
    const upstream = await callHeartCodeRp(cfg, '/api/rp/heartcode/pair/poll', {
      method: 'GET',
      query: { claimId, fingerprint, code },
      fetchImpl,
    });
    if (upstream.ok && upstream.data?.ok && upstream.data.state === 'redeemed' && upstream.data.session) {
      const cookieHeader = await mintHeartCodeSessionCookie(request, env, upstream.data.session);
      return jsonResponse(
        {
          ok: true,
          state: 'redeemed',
          session: await sanitizeSessionForClientAsync(upstream.data.session, env, 'heartcode', { fetchImpl }),
        },
        200,
        [cookieHeader]
      );
    }
    return jsonResponse(upstream.data, upstream.status);
  }

  // POST /api/heartbadge/redeem
  if (method === 'POST' && path === 'redeem') {
    if (!cfg.heartcodeEnabled) {
      return jsonResponse({ ok: false, reason: 'not_configured', message: 'HeartCode redemption is not configured yet.' }, 503);
    }
    const body = await readJsonBody(request);
    const code = typeof body.code === 'string' ? body.code : '';
    const fingerprint = typeof body.fingerprint === 'string' ? body.fingerprint.trim().slice(0, 128) : '';
    if (!isWellFormedHeartCode(code)) {
      return jsonResponse(
        {
          ok: false,
          reason: 'not_found',
          message: 'Enter an 8-character HeartCode (format XXXX-XXXX; letters I, O and digits 0, 1 are never used).',
        },
        400
      );
    }
    if (!fingerprint) return jsonResponse({ ok: false, message: 'Device fingerprint is required.' }, 400);

    const matchedTestCode = matchesConfiguredTestCode(cfg, code);
    if (matchedTestCode) {
      const { payload, cookieHeader } = await mintTestPassSessionCookie(request, env, matchedTestCode);
      return jsonResponse(
        { ok: true, session: sanitizeSessionForClient(payload, env, 'test_pass') },
        200,
        [cookieHeader]
      );
    }
    if (!cfg.rpKey) {
      return jsonResponse({ ok: false, reason: 'not_configured', message: 'HeartCode redemption requires HEARTBADGE_RP_KEY.' }, 503);
    }
    const upstream = await callHeartCodeRp(cfg, '/api/rp/heartcode/redeem', {
      method: 'POST',
      body: { code: formatHeartCode(code), fingerprint },
      fetchImpl,
    });
    if (upstream.ok && upstream.data?.ok && upstream.data.session) {
      const cookieHeader = await mintHeartCodeSessionCookie(request, env, upstream.data.session);
      return jsonResponse(
        { ok: true, session: await sanitizeSessionForClientAsync(upstream.data.session, env, 'heartcode', { fetchImpl }) },
        200,
        [cookieHeader]
      );
    }
    return jsonResponse(upstream.data, upstream.status);
  }

  // POST /api/heartbadge/passkey/handoff
  if (method === 'POST' && path === 'passkey/handoff') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Shop passkeys are not enabled on this host yet.' }, 503);
    const body = await readJsonBody(request);
    const handoffToken = typeof body.handoffToken === 'string' ? body.handoffToken.trim() : '';
    if (!handoffToken) return jsonResponse({ ok: false, message: 'Missing passkey setup token.' }, 400);

    const upstream = await callHeartCodeRp(cfg, '/api/rp/heartcode/handoff/consume', {
      method: 'POST',
      body: { handoffToken },
      fetchImpl,
    });
    if (!upstream.ok || !upstream.data?.ok || !upstream.data?.session) {
      return jsonResponse(
        { ok: false, reason: upstream.data?.reason || 'invalid', message: upstream.data?.message || 'Unable to verify passkey handoff.' },
        upstream.status || 400
      );
    }
    const { purpose, session } = upstream.data;
    const passkeys = await listMemberPasskeys(env.DB, session.memberRef);
    const cookieHeader = await mintPasskeySessionCookie(request, env, session, passkeys.length);
    let registrationOptions = null;
    if (purpose === 'enroll_passkey') {
      const challenge = await issueChallenge(env.DB, { kind: 'register', memberRef: session.memberRef });
      registrationOptions = buildRegistrationOptions({
        cfg,
        memberRef: session.memberRef,
        displayId: session.displayId,
        challenge,
        excludeIds: passkeys.map((p) => p.id),
      });
    }
    return jsonResponse(
      {
        ok: true,
        purpose,
        session: await sanitizeSessionForClientAsync({ ...session, passkeyCount: passkeys.length }, env, 'passkey', { fetchImpl }),
        passkeys,
        registrationOptions,
      },
      200,
      [cookieHeader]
    );
  }

  // POST /api/heartbadge/passkey/register/start
  if (method === 'POST' && path === 'passkey/register/start') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Passkeys are unavailable.' }, 503);
    const { connected, envelope } = await readHeartBadgeSession(request, env, { liveCheck: false });
    if (!connected || !envelope?.memberRef) return jsonResponse({ ok: false, message: 'Connect your HeartBadge first.' }, 401);
    const passkeys = await listMemberPasskeys(env.DB, envelope.memberRef);
    const challenge = await issueChallenge(env.DB, { kind: 'register', memberRef: envelope.memberRef });
    const options = buildRegistrationOptions({
      cfg,
      memberRef: envelope.memberRef,
      displayId: envelope.displayId,
      challenge,
      excludeIds: passkeys.map((p) => p.id),
    });
    return jsonResponse({ ok: true, options });
  }

  // POST /api/heartbadge/passkey/register/finish
  if (method === 'POST' && path === 'passkey/register/finish') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Passkeys are unavailable.' }, 503);
    const { connected, envelope } = await readHeartBadgeSession(request, env, { liveCheck: false });
    if (!connected || !envelope?.memberRef) return jsonResponse({ ok: false, message: 'Session expired. Reconnect HeartBadge.' }, 401);
    const body = await readJsonBody(request);
    const credential = body.credential;
    const challenge = typeof body.challenge === 'string' ? body.challenge.trim() : '';
    const deviceLabel = typeof body.deviceLabel === 'string' && body.deviceLabel.trim() ? body.deviceLabel.trim().slice(0, 64) : 'Personal device';
    if (!credential || !challenge) return jsonResponse({ ok: false, message: 'Incomplete passkey response.' }, 400);

    const okChallenge = await consumeChallenge(env.DB, { challenge, kind: 'register', memberRef: envelope.memberRef });
    if (!okChallenge) return jsonResponse({ ok: false, message: 'Passkey setup challenge expired. Try again.' }, 400);
    try {
      const verified = await verifyWebAuthnRegistration({
        response: credential,
        expectedChallenge: challenge,
        expectedOrigin: cfg.origin,
        expectedRpId: cfg.webauthnRpId,
      });
      await env.DB.prepare(
        `INSERT INTO member_passkeys
           (credential_id, member_ref, public_key_spki, algorithm, sign_count, device_label, transports_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(credential_id) DO UPDATE SET sign_count = excluded.sign_count, device_label = excluded.device_label`
      )
        .bind(
          verified.credentialId,
          envelope.memberRef,
          verified.publicKeySpki,
          verified.algorithm,
          verified.signCount,
          deviceLabel,
          JSON.stringify(verified.transports),
          new Date().toISOString()
        )
        .run();
      const passkeys = await listMemberPasskeys(env.DB, envelope.memberRef);
      await callHeartCodeRp(cfg, '/api/rp/heartcode/passkey-sync', {
        method: 'POST',
        body: { memberRef: envelope.memberRef, passkeyCount: passkeys.length },
        fetchImpl,
      }).catch(() => undefined);
      const refreshed = await mintPasskeySessionCookie(request, env, envelope, passkeys.length);
      return jsonResponse(
        { ok: true, passkeys, passkeyCount: passkeys.length, session: await sanitizeSessionForClientAsync({ ...envelope, passkeyCount: passkeys.length }, env, 'passkey', { fetchImpl }) },
        200,
        [refreshed]
      );
    } catch (err) {
      return jsonResponse({ ok: false, message: err instanceof Error ? `Passkey verification failed (${err.message}).` : 'Passkey verification failed.' }, 400);
    }
  }

  // POST /api/heartbadge/passkey/login/start
  if (method === 'POST' && path === 'passkey/login/start') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Passkeys are unavailable.' }, 503);
    const challenge = await issueChallenge(env.DB, { kind: 'login', memberRef: null });
    return jsonResponse({
      ok: true,
      options: { rpId: cfg.webauthnRpId, challenge, allowCredentials: [], timeout: 300000, userVerification: 'required' },
    });
  }

  // POST /api/heartbadge/passkey/login/finish
  if (method === 'POST' && path === 'passkey/login/finish') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Passkeys are unavailable.' }, 503);
    const body = await readJsonBody(request);
    const credential = body.credential;
    const challenge = typeof body.challenge === 'string' ? body.challenge.trim() : '';
    if (!credential?.id || !challenge) return jsonResponse({ ok: false, message: 'Incomplete passkey sign-in response.' }, 400);
    const okChallenge = await consumeChallenge(env.DB, { challenge, kind: 'login' });
    if (!okChallenge) return jsonResponse({ ok: false, message: 'Passkey sign-in expired. Please try again.' }, 400);

    const stored = await env.DB.prepare(`SELECT * FROM member_passkeys WHERE credential_id = ? LIMIT 1`).bind(credential.id).first();
    if (!stored) return jsonResponse({ ok: false, reason: 'not_found', message: 'Passkey is no longer registered. Pair with HeartBadge to register a new one.' }, 404);

    try {
      const verified = await verifyWebAuthnAuthentication({
        response: credential,
        expectedChallenge: challenge,
        expectedOrigin: cfg.origin,
        expectedRpId: cfg.webauthnRpId,
        storedPublicKeySpki: stored.public_key_spki,
        storedAlgorithm: Number(stored.algorithm),
        storedSignCount: Number(stored.sign_count || 0),
      });
      await env.DB.prepare(`UPDATE member_passkeys SET sign_count = ?, last_used_at = ? WHERE credential_id = ?`)
        .bind(verified.newSignCount, new Date().toISOString(), stored.credential_id)
        .run();

      const memberCheck = await callHeartCodeRp(cfg, '/api/rp/heartcode/member-check', {
        method: 'POST',
        body: { memberRef: stored.member_ref, consumeRace: false },
        fetchImpl,
      });
      if (!memberCheck.ok || !memberCheck.data?.ok || !memberCheck.data.valid || !memberCheck.data.session) {
        return jsonResponse({ ok: false, reason: memberCheck.data?.reason || 'disconnected', message: 'HeartBadge connection was revoked. Reconnect to continue.' }, 403);
      }
      const passkeys = await listMemberPasskeys(env.DB, stored.member_ref);
      const cookieHeader = await mintPasskeySessionCookie(request, env, memberCheck.data.session, passkeys.length);
      return jsonResponse(
        { ok: true, session: await sanitizeSessionForClientAsync({ ...memberCheck.data.session, passkeyCount: passkeys.length }, env, 'passkey', { fetchImpl }) },
        200,
        [cookieHeader]
      );
    } catch (err) {
      return jsonResponse({ ok: false, message: err instanceof Error ? `Passkey sign-in failed (${err.message}).` : 'Passkey sign-in failed.' }, 401);
    }
  }

  // GET /api/heartbadge/passkey/list
  if (method === 'GET' && path === 'passkey/list') {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: true, passkeys: [] });
    const { connected, envelope } = await readHeartBadgeSession(request, env, { liveCheck: false });
    if (!connected || !envelope?.memberRef) return jsonResponse({ ok: false, message: 'Authentication required.' }, 401);
    const passkeys = await listMemberPasskeys(env.DB, envelope.memberRef);
    return jsonResponse({ ok: true, passkeys });
  }

  // DELETE /api/heartbadge/passkey/:id
  if (method === 'DELETE' && path.startsWith('passkey/')) {
    if (!cfg.passkeysEnabled) return jsonResponse({ ok: false, message: 'Passkeys unavailable.' }, 503);
    const credId = path.slice('passkey/'.length);
    const { connected, envelope } = await readHeartBadgeSession(request, env, { liveCheck: false });
    if (!connected || !envelope?.memberRef) return jsonResponse({ ok: false, message: 'Authentication required.' }, 401);
    await env.DB.prepare(`DELETE FROM member_passkeys WHERE credential_id = ? AND member_ref = ?`)
      .bind(decodeURIComponent(credId), envelope.memberRef)
      .run();
    const passkeys = await listMemberPasskeys(env.DB, envelope.memberRef);
    await callHeartCodeRp(cfg, '/api/rp/heartcode/passkey-sync', {
      method: 'POST',
      body: { memberRef: envelope.memberRef, passkeyCount: passkeys.length },
      fetchImpl,
    }).catch(() => undefined);
    return jsonResponse({ ok: true, passkeys, passkeyCount: passkeys.length });
  }

  // GET /api/heartbadge/oidc/start
  if (method === 'GET' && path === 'oidc/start') {
    const url = new URL(request.url);
    const nextPath = sanitizeNextPath(url.searchParams.get('next'), '/');
    const secret = await deriveCookieSecret(env);
    if (!cfg.oidcEnabled || !secret) {
      return redirectResponse(`${nextPath}${nextPath.includes('?') ? '&' : '?'}hb_error=oidc_not_configured`);
    }
    try {
      const discovery = await fetchOidcDiscovery(cfg.apiBase, fetchImpl);
      const state = randomToken(32);
      const nonce = randomToken(32);
      const codeVerifier = randomToken(48);
      const codeChallenge = await sha256Base64Url(codeVerifier);
      const exp = Math.floor(Date.now() / 1000) + OIDC_TX_TTL_SEC;
      const txCookieVal = await signEnvelope({ state, nonce, codeVerifier, nextPath, exp }, secret);
      const names = cookieNames(request);

      const authUrl = new URL(discovery.authorization_endpoint);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('client_id', cfg.oidcClientId);
      authUrl.searchParams.set('redirect_uri', cfg.oidcRedirectUri);
      authUrl.searchParams.set('scope', 'openid profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');

      return redirectResponse(authUrl.toString(), [
        ['Set-Cookie', serializeCookie(names.oidcTx, txCookieVal, { maxAgeSec: OIDC_TX_TTL_SEC, https: names.https })],
      ]);
    } catch {
      return redirectResponse(`${nextPath}${nextPath.includes('?') ? '&' : '?'}hb_error=oidc_unavailable`);
    }
  }

  // GET /api/heartbadge/oidc/callback
  if (method === 'GET' && path === 'oidc/callback') {
    const secret = await deriveCookieSecret(env);
    const names = cookieNames(request);
    const clearTx = ['Set-Cookie', clearCookie(names.oidcTx, names.https)];
    const cookies = parseCookies(request);
    const tx = await verifyEnvelope(cookies[names.oidcTx], secret);
    const nextPath = sanitizeNextPath(tx?.nextPath, '/');
    const sep = nextPath.includes('?') ? '&' : '?';

    if (!cfg.oidcEnabled || !secret) {
      return redirectResponse(`${nextPath}${sep}hb_error=oidc_not_configured`, [clearTx]);
    }
    const url = new URL(request.url);
    const oauthErr = url.searchParams.get('error');
    if (oauthErr) {
      const safeErr = oauthErr === 'access_denied' ? 'access_denied' : 'oidc_failed';
      return redirectResponse(`${nextPath}${sep}hb_error=${safeErr}`, [clearTx]);
    }
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    if (!tx || !code || !state || !timingSafeEqual(state, tx.state)) {
      return redirectResponse(`${nextPath}${sep}hb_error=invalid_state`, [clearTx]);
    }
    try {
      const discovery = await fetchOidcDiscovery(cfg.apiBase, fetchImpl);
      const basicCreds = btoa(`${cfg.oidcClientId}:${cfg.oidcClientSecret}`);
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.oidcRedirectUri,
        code_verifier: tx.codeVerifier,
      });
      const tokenRes = await fetchImpl(discovery.token_endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicCreds}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
      });
      const tokenBody = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok || !tokenBody?.id_token) {
        return redirectResponse(`${nextPath}${sep}hb_error=token_exchange_failed`, [clearTx]);
      }
      const jwks = await fetchJwks(discovery.jwks_uri, fetchImpl);
      let claims = await verifyEd25519IdToken(tokenBody.id_token, jwks, {
        issuer: discovery.issuer,
        audience: cfg.oidcClientId,
        nonce: tx.nonce,
      });
      // Optional userinfo enrichment if handle wasn't inside ID token
      if (!claims.preferred_username && !claims.handle && !claims.displayId && tokenBody.access_token && discovery.userinfo_endpoint) {
        try {
          const uiRes = await fetchImpl(discovery.userinfo_endpoint, {
            headers: { Authorization: `Bearer ${tokenBody.access_token}`, Accept: 'application/json' },
          });
          if (uiRes.ok) {
            const ui = await uiRes.json().catch(() => ({}));
            claims = { ...ui, ...claims };
          }
        } catch {}
      }
      const { cookieHeader } = await mintOidcSessionCookie(request, env, claims);
      return redirectResponse(`${nextPath}${sep}hb_connected=1`, [clearTx, cookieHeader]);
    } catch {
      return redirectResponse(`${nextPath}${sep}hb_error=verification_failed`, [clearTx]);
    }
  }

  // POST /api/heartbadge/logout
  if (method === 'POST' && path === 'logout') {
    const names = cookieNames(request);
    return jsonResponse({ ok: true }, 200, [
      ['Set-Cookie', clearCookie(names.session, names.https)],
      ['Set-Cookie', clearCookie(names.oidcTx, names.https)],
    ]);
  }

  return jsonResponse({ ok: false, error: 'Not found.' }, 404);
}

export function onRequest(context) {
  const segs = context.params?.path;
  const subPath = Array.isArray(segs) ? segs.join('/') : String(segs || '');
  return handleHeartBadgeRequest({ request: context.request, env: context.env, subPath });
}
