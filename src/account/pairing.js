import { API_BASE_URL } from '../api/config';
import { apiJson, extractError } from '../api/client';

const MAX_CODE_LEN = 8;
const MAX_DEVICE_NAME_LEN = 64;
const MIN_POLL_SECONDS = 3;
const DEFAULT_POLL_SECONDS = 5;
const DEFAULT_EXPIRES_SECONDS = 600;

export function normalizeUserCode(raw) {
  return String(raw || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, MAX_CODE_LEN);
}

export function formatUserCode(raw) {
  const clean = normalizeUserCode(raw);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function isCompleteUserCode(raw) {
  return normalizeUserCode(raw).length === MAX_CODE_LEN;
}

export function buildDeviceName(nativeBridge = globalThis.CrimsonNative) {
  const version = typeof nativeBridge?.appVersion === 'string' ? nativeBridge.appVersion.trim() : '';
  const name = version ? `Crimson TV ${version}` : 'Crimson TV';
  return name.slice(0, MAX_DEVICE_NAME_LEN).trim();
}

export function clampPollIntervalMs(intervalSeconds) {
  const secs = Number(intervalSeconds);
  const clamped = Number.isFinite(secs) && secs > 0 ? Math.max(MIN_POLL_SECONDS, secs) : DEFAULT_POLL_SECONDS;
  return Math.round(clamped * 1000);
}

export function resolveExpiresAt(data, now = Date.now()) {
  if (data?.expires_at) {
    const parsed = Date.parse(data.expires_at);
    if (Number.isFinite(parsed)) return parsed;
  }
  const expiresIn = Number(data?.expires_in);
  const secs = Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : DEFAULT_EXPIRES_SECONDS;
  return now + Math.round(secs * 1000);
}

export function remainingSeconds(expiresAt, now = Date.now()) {
  if (!Number.isFinite(expiresAt)) return 0;
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

export function formatCountdown(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function buildVerificationUrl(data, origin = globalThis.location?.origin || '') {
  if (typeof data?.verification_uri_complete === 'string' && data.verification_uri_complete.trim()) {
    return data.verification_uri_complete.trim();
  }
  const base =
    (typeof data?.verification_uri === 'string' && data.verification_uri.trim())
    || (origin ? `${origin.replace(/\/$/, '')}/pair` : '/pair');
  const code = formatUserCode(data?.user_code);
  if (!code) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}code=${encodeURIComponent(code)}`;
}

export function displayVerificationUri(data, origin = globalThis.location?.origin || '') {
  let uri = typeof data?.verification_uri === 'string' ? data.verification_uri.trim() : '';
  if (!uri && typeof data?.verification_uri_complete === 'string') {
    uri = data.verification_uri_complete.trim().split('?')[0];
  }
  if (!uri) {
    uri = origin ? `${origin.replace(/\/$/, '')}/pair` : '/pair';
  }
  return uri.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

// Only /pair preserves its return path across the login wall; all other logins go home.
export function postLoginDestination(location) {
  if (location?.pathname === '/pair') {
    return `${location.pathname}${location.search || ''}`;
  }
  return '/';
}

export function pairingErrorMessage(status, serverError) {
  const clean = typeof serverError === 'string' ? serverError.trim() : '';
  if (clean && !/^Request failed \(\d+\)$/.test(clean)) return clean;
  if (status === 400) return 'Enter the 8-character code shown on your TV.';
  if (status === 404) return 'Code not found. Check the code on your TV or get a new one.';
  if (status === 409) return 'This code was already used or has expired. Get a new code on your TV.';
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.';
  return 'Could not pair this TV. Try again in a moment.';
}

export async function startDevicePairing({ deviceName = buildDeviceName(), signal, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${API_BASE_URL}/auth/device/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_name: deviceName }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractError(data, `Could not start pairing (${res.status})`));
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function pollDeviceToken(deviceCode, { signal, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${API_BASE_URL}/auth/device/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_code: deviceCode }),
    signal,
  });
  if (res.status === 410) return { status: 'expired' };
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractError(data, `Polling failed (${res.status})`));
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function approveDeviceCode(userCode) {
  const formatted = formatUserCode(userCode);
  try {
    return await apiJson('/auth/device/approve', {
      json: { user_code: formatted },
    });
  } catch (err) {
    const wrapped = new Error(pairingErrorMessage(err?.status, err?.message));
    wrapped.status = err?.status;
    throw wrapped;
  }
}

export function createPairingPoller({
  deviceCode,
  intervalMs,
  expiresAt,
  poll = pollDeviceToken,
  onApproved,
  onExpired,
  onPending,
  onError,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let stopped = false;
  let timerId = null;
  let controller = null;
  let consecutiveErrors = 0;

  const stop = () => {
    stopped = true;
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
    if (controller) {
      controller.abort();
      controller = null;
    }
  };

  const schedule = () => {
    if (stopped) return;
    if (Number.isFinite(expiresAt) && now() >= expiresAt) {
      stop();
      onExpired?.();
      return;
    }
    timerId = setTimer(tick, intervalMs);
  };

  const tick = async () => {
    timerId = null;
    if (stopped) return;
    if (Number.isFinite(expiresAt) && now() >= expiresAt) {
      stop();
      onExpired?.();
      return;
    }
    controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    try {
      const result = await poll(deviceCode, { signal: controller?.signal });
      controller = null;
      if (stopped) return;
      if (result?.status === 'approved' && result?.session_token) {
        stop();
        onApproved?.(result);
        return;
      }
      if (result?.status === 'expired') {
        stop();
        onExpired?.();
        return;
      }
      consecutiveErrors = 0;
      onPending?.();
      schedule();
    } catch (err) {
      controller = null;
      if (stopped || err?.name === 'AbortError') return;
      consecutiveErrors += 1;
      onError?.(err, consecutiveErrors);
      schedule();
    }
  };

  schedule();
  return { stop };
}
