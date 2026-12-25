// Shared browser HeartBadge Connect client for Steadwell Shop & Admin Console.
// Supports QR Pairing, 8-character HeartCodes, Proof of Pulse OIDC, WebAuthn Passkeys,
// and Customer Order Management (/api/member/orders/*).

import { renderQrSvg } from './qr.mjs';

export const HEARTCODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const FP_STORAGE_KEY = 'steadwell_shop_device_fp_v1';

const OIDC_ERROR_MESSAGES = {
  access_denied: 'HeartBadge sign-in was canceled. Connect your badge whenever you are ready.',
  invalid_state: 'Your HeartBadge sign-in window expired. Please try again.',
  token_exchange_failed: 'Could not complete HeartBadge verification. Please try again.',
  verification_failed: 'HeartBadge token verification failed. Please retry.',
  oidc_not_configured: 'One-click HeartBadge OIDC is finishing setup — pair with a HeartCode or QR code below.',
  oidc_unavailable: 'HeartBadge is momentarily unreachable. Retry in a few seconds.',
  oidc_failed: 'HeartBadge sign-in could not be completed. Please try again.',
};

function b64UrlToUint8(value) {
  const padded = String(value).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(value).length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function uint8ToB64Url(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function supportsBrowserPasskeys() {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

function getFriendlyDeviceName() {
  if (typeof navigator === 'undefined') return 'Personal device';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android phone';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'Personal device';
}

export function normalizeHeartCode(value) {
  return String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

export function formatHeartCode(value) {
  const norm = normalizeHeartCode(value).slice(0, 8);
  if (norm.length <= 4) return norm;
  return `${norm.slice(0, 4)}-${norm.slice(4)}`;
}

export function isWellFormedHeartCode(value) {
  const norm = normalizeHeartCode(value);
  if (norm.length !== 8) return false;
  for (const ch of norm) {
    if (!HEARTCODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

export function getOrCreateDeviceFingerprint() {
  if (typeof localStorage === 'undefined') return 'node-test-shop';
  try {
    const existing = localStorage.getItem(FP_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `sws_${crypto.randomUUID().replace(/-/g, '')}`
        : `sws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(FP_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `sws_${Date.now().toString(36)}`;
  }
}

export class HeartBadgeShopClient {
  constructor({ label = 'Steadwell Shop' } = {}) {
    this.label = label;
    this.fingerprint = getOrCreateDeviceFingerprint();
    this.connected = false;
    this.session = null;
    this.capabilities = {
      heartcodeEnabled: false,
      passkeysEnabled: false,
      oidcEnabled: false,
      heartbadgeOrigin: 'https://heartbadge.com',
      rpId: 'steadwell-shop',
    };
    this.pair = null;
    this.passkeys = [];
    this.pollTimer = null;
    this.lastNotice = '';
    this.lastError = '';
    this.offlineMode = false;
    this.busy = false;
    this.onChange = null;
  }

  emit() {
    if (typeof this.onChange === 'function') this.onChange(this.getSnapshot());
  }

  getSnapshot() {
    return {
      connected: this.connected,
      session: this.session,
      capabilities: this.capabilities,
      pair: this.pair,
      passkeys: this.passkeys,
      browserSupportsPasskeys: supportsBrowserPasskeys(),
      lastNotice: this.lastNotice,
      lastError: this.lastError,
      offlineMode: this.offlineMode,
      busy: this.busy,
    };
  }

  readUrlFeedback() {
    if (typeof window === 'undefined' || !window.location?.search) return null;
    const url = new URL(window.location.href);
    const err = url.searchParams.get('hb_error');
    const ok = url.searchParams.get('hb_connected');
    const handoffToken = url.searchParams.get('passkey_handoff');
    if (err) {
      this.lastError = OIDC_ERROR_MESSAGES[err] || OIDC_ERROR_MESSAGES.oidc_failed;
      url.searchParams.delete('hb_error');
    }
    if (ok) {
      this.lastNotice = 'HeartBadge connected!';
      url.searchParams.delete('hb_connected');
    }
    if (handoffToken) {
      url.searchParams.delete('passkey_handoff');
      url.searchParams.delete('action');
    }
    if (err || ok || handoffToken) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
    return handoffToken ? { handoffToken } : null;
  }

  async init() {
    const handoff = this.readUrlFeedback();
    try {
      const res = await fetch('/api/heartbadge/status', { credentials: 'same-origin' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        this.offlineMode = true;
        this.emit();
        return this.getSnapshot();
      }
      const data = await res.json();
      if (data?.capabilities) this.capabilities = { ...this.capabilities, ...data.capabilities };
      this.connected = Boolean(data?.connected && data?.session);
      this.session = this.connected ? data.session : null;
      this.offlineMode = false;

      if (!this.connected && (data?.reason === 'disconnected' || data?.reason === 'expired' || data?.reason === 'revoked')) {
        this.lastError = 'Your HeartBadge session expired or was disconnected. Reconnect below.';
      }
      if (handoff?.handoffToken) {
        await this.consumePasskeyHandoff(handoff.handoffToken);
      }
    } catch {
      this.offlineMode = true;
    }
    this.emit();
    return this.getSnapshot();
  }

  stopPolling() {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async startPair() {
    this.stopPolling();
    this.lastError = '';
    this.lastNotice = '';
    this.busy = true;
    this.emit();
    try {
      const res = await fetch('/api/heartbadge/pair/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fingerprint: this.fingerprint, label: this.label }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.code || !data?.claimId) {
        throw new Error(data?.error || data?.message || 'Unable to start HeartBadge QR pairing.');
      }
      this.pair = {
        code: formatHeartCode(data.code),
        claimId: data.claimId,
        approveUrl: data.approveUrl || `${this.capabilities.heartbadgeOrigin}/apps?heartcode=${encodeURIComponent(formatHeartCode(data.code))}`,
        expiresAt: data.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        pollIntervalMs: Math.max(1500, Number(data.pollIntervalMs) || 2500),
      };
      this.busy = false;
      this.emit();
      this.schedulePoll();
      return { ok: true, pair: this.pair };
    } catch (err) {
      this.busy = false;
      this.lastError = err.message || 'Unable to start QR pairing.';
      this.emit();
      return { ok: false, error: this.lastError };
    }
  }

  schedulePoll() {
    this.stopPolling();
    if (!this.pair || this.connected) return;
    const expMs = Date.parse(this.pair.expiresAt || '');
    if (Number.isFinite(expMs) && Date.now() >= expMs) {
      this.pair = null;
      this.lastError = 'Pairing code expired. Generate a fresh QR code to continue.';
      this.emit();
      return;
    }
    this.pollTimer = setTimeout(() => this.pollPairOnce(), this.pair.pollIntervalMs || 2500);
  }

  async pollPairOnce() {
    if (!this.pair || this.connected) return;
    try {
      const qs = new URLSearchParams({
        claimId: this.pair.claimId,
        fingerprint: this.fingerprint,
        code: this.pair.code,
      });
      const res = await fetch(`/api/heartbadge/pair/poll?${qs.toString()}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data.state === 'redeemed' && data.session) {
        this.stopPolling();
        this.pair = null;
        this.connected = true;
        this.session = data.session;
        this.lastError = '';
        this.lastNotice = `Connected as ${data.session.displayId || data.session.handle || 'HeartBadge member'}!`;
        this.emit();
        return;
      }
      if (data?.state === 'expired' || data?.state === 'denied' || data?.state === 'canceled') {
        this.stopPolling();
        this.pair = null;
        this.lastError = data.state === 'expired' ? 'Pairing code expired.' : 'Pairing request was canceled.';
        this.emit();
        return;
      }
    } catch {}
    this.schedulePoll();
  }

  async redeemCode(codeInput) {
    this.lastError = '';
    this.lastNotice = '';
    if (!isWellFormedHeartCode(codeInput)) {
      this.lastError = 'Enter an 8-character HeartCode (letters I, O and digits 0, 1 are never used).';
      this.emit();
      return { ok: false, error: this.lastError };
    }
    this.busy = true;
    this.emit();
    try {
      const res = await fetch('/api/heartbadge/redeem', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: formatHeartCode(codeInput), fingerprint: this.fingerprint }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.session) {
        throw new Error(data?.message || data?.error || 'Could not redeem that HeartCode.');
      }
      this.stopPolling();
      this.pair = null;
      this.busy = false;
      this.connected = true;
      this.session = data.session;
      this.lastNotice = `Connected as ${data.session.displayId || 'HeartBadge member'}.`;
      this.emit();
      return { ok: true, session: this.session };
    } catch (err) {
      this.busy = false;
      this.lastError = err.message || 'Could not redeem that HeartCode.';
      this.emit();
      return { ok: false, error: this.lastError };
    }
  }

  startOidc(nextPath = '/') {
    const target = `/api/heartbadge/oidc/start?next=${encodeURIComponent(nextPath)}`;
    window.location.assign(target);
  }

  async consumePasskeyHandoff(handoffToken) {
    try {
      const res = await fetch('/api/heartbadge/passkey/handoff', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handoffToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data.session) {
        this.connected = true;
        this.session = data.session;
        this.passkeys = Array.isArray(data.passkeys) ? data.passkeys : [];
        this.lastNotice = 'HeartBadge connected via passkey handoff.';
      }
    } catch {}
  }

  async loginWithPasskey() {
    this.lastError = '';
    this.lastNotice = '';
    if (!supportsBrowserPasskeys()) {
      this.lastError = 'Passkeys are not supported in this browser.';
      this.emit();
      return { ok: false };
    }
    this.busy = true;
    this.emit();
    try {
      const startRes = await fetch('/api/heartbadge/passkey/login/start', { method: 'POST', credentials: 'same-origin' });
      const startData = await startRes.json().catch(() => ({}));
      if (!startRes.ok || !startData?.options?.challenge) {
        throw new Error(startData?.message || 'Unable to start passkey sign-in.');
      }
      const opts = startData.options;
      const assertion = await navigator.credentials.get({
        publicKey: {
          rpId: opts.rpId,
          challenge: b64UrlToUint8(opts.challenge),
          allowCredentials: [],
          timeout: opts.timeout || 300000,
          userVerification: 'required',
        },
      });
      if (!assertion) throw new Error('Passkey sign-in was canceled.');
      const finishRes = await fetch('/api/heartbadge/passkey/login/finish', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge: opts.challenge,
          credential: {
            id: assertion.id,
            rawId: uint8ToB64Url(assertion.rawId),
            type: assertion.type,
            response: {
              clientDataJSON: uint8ToB64Url(assertion.response.clientDataJSON),
              authenticatorData: uint8ToB64Url(assertion.response.authenticatorData),
              signature: uint8ToB64Url(assertion.response.signature),
              userHandle: assertion.response.userHandle ? uint8ToB64Url(assertion.response.userHandle) : null,
            },
          },
        }),
      });
      const finishData = await finishRes.json().catch(() => ({}));
      if (!finishRes.ok || !finishData?.ok || !finishData?.session) {
        throw new Error(finishData?.message || 'Passkey sign-in failed.');
      }
      this.stopPolling();
      this.pair = null;
      this.busy = false;
      this.connected = true;
      this.session = finishData.session;
      this.lastNotice = `Signed in with passkey as ${finishData.session.displayId || 'member'}.`;
      this.emit();
      return { ok: true, session: this.session };
    } catch (err) {
      this.busy = false;
      this.lastError = err?.name === 'NotAllowedError' ? 'Passkey sign-in was canceled.' : (err.message || 'Passkey sign-in failed.');
      this.emit();
      return { ok: false, error: this.lastError };
    }
  }

  async enrollPasskey() {
    this.lastError = '';
    this.lastNotice = '';
    if (!supportsBrowserPasskeys()) {
      this.lastError = 'Passkeys are not supported in this browser.';
      this.emit();
      return { ok: false };
    }
    try {
      const startRes = await fetch('/api/heartbadge/passkey/register/start', { method: 'POST', credentials: 'same-origin' });
      const startData = await startRes.json().catch(() => ({}));
      if (!startRes.ok || !startData?.options?.challenge) {
        throw new Error(startData?.message || 'Unable to start passkey registration.');
      }
      const opts = startData.options;
      const cred = await navigator.credentials.create({
        publicKey: {
          ...opts,
          challenge: b64UrlToUint8(opts.challenge),
          user: { ...opts.user, id: b64UrlToUint8(opts.user.id) },
          excludeCredentials: (opts.excludeCredentials || []).map((c) => ({ ...c, id: b64UrlToUint8(c.id) })),
        },
      });
      if (!cred) throw new Error('Passkey registration was canceled.');
      const finishRes = await fetch('/api/heartbadge/passkey/register/finish', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge: opts.challenge,
          deviceLabel: getFriendlyDeviceName(),
          credential: {
            id: cred.id,
            rawId: uint8ToB64Url(cred.rawId),
            type: cred.type,
            response: {
              clientDataJSON: uint8ToB64Url(cred.response.clientDataJSON),
              attestationObject: uint8ToB64Url(cred.response.attestationObject),
              transports: typeof cred.response.getTransports === 'function' ? cred.response.getTransports() : [],
            },
          },
        }),
      });
      const finishData = await finishRes.json().catch(() => ({}));
      if (!finishRes.ok || !finishData?.ok) throw new Error(finishData?.message || 'Could not register passkey.');
      this.passkeys = finishData.passkeys || [];
      if (finishData.session) this.session = finishData.session;
      this.lastNotice = 'Passkey saved on this device!';
      this.emit();
      return { ok: true };
    } catch (err) {
      this.lastError = err?.name === 'NotAllowedError' ? 'Passkey setup canceled.' : (err.message || 'Passkey setup failed.');
      this.emit();
      return { ok: false, error: this.lastError };
    }
  }

  async logout() {
    this.stopPolling();
    this.pair = null;
    try {
      await fetch('/api/heartbadge/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {}
    this.connected = false;
    this.session = null;
    this.passkeys = [];
    this.lastNotice = 'Signed out of HeartBadge.';
    this.lastError = '';
    this.emit();
  }

  async fetchMyOrders() {
    const res = await fetch('/api/member/orders', { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Could not load your orders.');
    return data.orders || [];
  }

  async claimOrder(orderNumber, email) {
    const res = await fetch('/api/member/orders/claim', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderNumber, email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Could not link that order.');
    return data.order;
  }

  async updateOrder(orderId, payload) {
    const res = await fetch(`/api/member/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Could not update order.');
    return data;
  }

  async sendOrderMessage(orderId, payload) {
    const res = await fetch(`/api/member/orders/${encodeURIComponent(orderId)}/messages`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Could not send message.');
    return data;
  }
}

export function renderHeartBadgeConnectMarkup(snap, { nextPath = '/', heading = 'Connect your HeartBadge', subtitle = '', esc }) {
  const caps = snap.capabilities || {};
  const qrHtml = snap.pair
    ? `<div class="hb-pair-card">
        <div class="hb-qr-box">${renderQrSvg(snap.pair.approveUrl, 'HeartBadge QR pairing code')}</div>
        <div class="hb-pair-meta">
          <small>Pairing HeartCode</small>
          <strong class="hb-code-big">${esc(snap.pair.code)}</strong>
          <div class="hb-pair-btns">
            <a class="hb-approve-link" href="${esc(snap.pair.approveUrl)}" target="_blank" rel="noopener">Approve on HeartBadge ↗</a>
            <button type="button" class="hb-link-btn" data-hb="start-pair">Refresh code</button>
          </div>
          <p class="hb-hint">Scan with your phone or click Approve on your signed-in HeartBadge dashboard — unlocks automatically.</p>
        </div>
      </div>`
    : caps.heartcodeEnabled
      ? `<button type="button" class="hb-btn hb-btn-primary" data-hb="start-pair" ${snap.busy ? 'disabled' : ''}>${snap.busy ? 'Generating QR code…' : 'Connect with HeartBadge QR / Code'}</button>`
      : '';

  const oidcBtn = caps.oidcEnabled
    ? `<button type="button" class="hb-btn hb-btn-primary" data-hb="oidc" data-next="${esc(nextPath)}">Continue with HeartBadge</button>`
    : '';

  const passkeyBtn = caps.passkeysEnabled && snap.browserSupportsPasskeys
    ? `<button type="button" class="hb-btn hb-btn-secondary" data-hb="passkey-login" ${snap.busy ? 'disabled' : ''}>Sign in with Passkey</button>`
    : '';

  const codeForm = caps.heartcodeEnabled
    ? `<form class="hb-code-form" data-hb-form="redeem">
        <label class="hb-label" for="hb-code-input">Or enter an 8-character HeartCode</label>
        <div class="hb-code-row">
          <input id="hb-code-input" name="code" maxlength="9" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX" class="hb-code-input">
          <button type="submit" class="hb-btn hb-btn-dark" ${snap.busy ? 'disabled' : ''}>Connect</button>
        </div>
      </form>`
    : '';

  const offlineNote = snap.offlineMode
    ? `<div class="hb-notice">Live HeartBadge APIs run on Cloudflare Pages (<code>npx wrangler pages dev dist</code> or <code>shop.steadwell.solutions</code>). Static file preview on localhost has no server worker.</div>`
    : (!caps.heartcodeEnabled && !caps.oidcEnabled
      ? `<div class="hb-notice">HeartBadge Connect is ready for deployment — add <code>HEARTBADGE_RP_KEY</code> (and/or OIDC credentials) in Cloudflare Pages to enable live sign-in.</div>`
      : '');

  return `<div class="hb-panel">
    ${heading ? `<h3 class="hb-heading">${esc(heading)}</h3>` : ''}
    ${subtitle ? `<p class="hb-sub">${esc(subtitle)}</p>` : ''}
    ${snap.lastError ? `<div class="hb-alert is-err" role="alert">${esc(snap.lastError)}</div>` : ''}
    ${snap.lastNotice ? `<div class="hb-alert is-ok" role="status">${esc(snap.lastNotice)}</div>` : ''}
    <div class="hb-lanes">
      ${oidcBtn}
      ${passkeyBtn}
      ${qrHtml}
    </div>
    ${codeForm}
    ${offlineNote}
    <p class="hb-foot">Don’t have a HeartBadge yet? <a href="${esc(caps.heartbadgeOrigin || 'https://heartbadge.com')}" target="_blank" rel="noopener">Get your HeartBadge at heartbadge.com ↗</a></p>
  </div>`;
}
