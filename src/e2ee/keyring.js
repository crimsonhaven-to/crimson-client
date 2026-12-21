// The member's message key on this device: whether it is unlocked, and the
// flows that unlock it, create it, or add another way to unlock it.
//
// A secret is what the member types: their password, their mnemonic (as the
// seed it derives and a way to sign a fresh challenge with it), or a recovery
// code. Every server call that reads or changes key material carries a proof
// made from the password or the mnemonic, never just the session.
import { useSyncExternalStore } from 'react';

import { SESSION_KEY, apiJson, getSessionToken } from '../api/client';
import {
  DecryptError, b64u, generateAccountKey, newRecoveryCode, nonExtractable, recoveryCodeBytes,
  supported, unwrapAccountKey, wrapAccountKey,
} from './crypto';
import { clearDeviceKey, loadDeviceKey, saveDeviceKey } from './deviceKey';

const api = {
  status: () => apiJson('/account/keys'),
  unlock: (proof) => apiJson('/account/keys/unlock', { json: proof }),
  create: (body) => apiJson('/account/keys', { json: body }),
  setWraps: (body) => apiJson('/account/keys/wraps', { method: 'PUT', json: body }),
};

// status: 'checking' | 'unsupported' | 'locked' | 'ready'. `server` is what the
// server says: { key, methods }, where methods name the secrets that unlock it.
let state = { status: 'checking', key: null, server: null };
const listeners = new Set();
let checking = null;
let busy = false;

function set(next) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export async function refreshE2ee() {
  if (busy) return checking;
  checking = (async () => {
    if (!getSessionToken()) return set({ status: 'locked', key: null, server: null });
    if (!(await supported())) return set({ status: 'unsupported', key: null });
    const [device, server] = await Promise.all([loadDeviceKey(), api.status()]);
    if (device && server.key && device.keyId === server.key.key_id) {
      return set({ status: 'ready', key: device, server });
    }
    // Replaced on another device, so this copy opens nothing new.
    if (device) await clearDeviceKey();
    return set({ status: 'locked', key: null, server });
  })().catch(() => set({ status: 'locked', key: null }));
  return checking;
}

function subscribe(listener) {
  listeners.add(listener);
  if (state.status === 'checking' && !checking) refreshE2ee();
  return () => listeners.delete(listener);
}

export const useE2ee = () => useSyncExternalStore(subscribe, () => state);

// Signing in or out, here or in another tab, changes whose key this would be.
window.addEventListener('crimson-auth', () => refreshE2ee());
window.addEventListener('storage', (e) => { if (e.key === SESSION_KEY || e.key === null) refreshE2ee(); });

// The unlocked key for code outside React, once the first check is done.
export async function currentKey() {
  if (!checking) refreshE2ee();
  await checking;
  return state.status === 'ready' ? state.key : null;
}

// --- secrets --------------------------------------------------------------
const proofFrom = async (secrets) => {
  if (secrets.password) return { password: secrets.password };
  if (secrets.mnemonic) return secrets.mnemonic.sign();
  throw new Error('Enter your password or your 12 words');
};

function secretFor(method, secrets) {
  if (method === 'mnemonic') return secrets.mnemonic?.seed;
  if (method === 'password') return secrets.password;
  if (method === 'recovery') return secrets.recoveryCode ? recoveryCodeBytes(secrets.recoveryCode) : null;
  return null;
}

// Tries each wrap the member gave a secret for. Returns the key (extractable,
// so more wraps can be made from it) and the methods whose wrap did not open.
async function openAny(keyId, wraps, secrets) {
  const failed = [];
  for (const method of ['mnemonic', 'password', 'recovery']) {
    const secret = secretFor(method, secrets);
    if (!secret || !wraps[method]) continue;
    try {
      const privateKey = await unwrapAccountKey({ method, ...wraps[method] }, keyId, secret, { extractable: true });
      return { privateKey, failed };
    } catch (err) {
      if (!(err instanceof DecryptError)) throw err;
      failed.push(method);
    }
  }
  return { privateKey: null, failed };
}

async function keep(keyId, privateKey) {
  await saveDeviceKey(keyId, await nonExtractable(privateKey));
}

// The status stays as it is meanwhile: a 'checking' spinner would unmount the
// form that started the work, losing its error or the recovery code it shows.
async function exclusively(work) {
  busy = true;
  try {
    return await work();
  } finally {
    busy = false;
    await refreshE2ee();
  }
}

// --- flows ------------------------------------------------------------------
// A new key, wrapped under every secret given. Replaces any key there was, so
// messages sent to the old one stay unreadable.
export const createKey = (secrets) => exclusively(async () => {
  const key = await generateAccountKey();
  const methods = ['mnemonic', 'password'].filter((m) => secretFor(m, secrets));
  const wraps = await Promise.all(methods.map((m) => wrapAccountKey(key.privateKey, key.keyId, m, secretFor(m, secrets))));
  await api.create({ public_key: b64u(key.publicKeyRaw), wraps, proof: await proofFrom(secrets) });
  await keep(key.keyId, key.privateKey);
});

// Unlocks this device. A password or mnemonic whose wrap is missing (after a
// password reset, or a freshly linked email) gets one, once something opened.
export async function unlock(secrets) {
  const { key: existing } = await api.status();
  if (!existing) return createKey(secrets);
  return exclusively(async () => {
    const { key, wraps } = await api.unlock(await proofFrom(secrets));
    const { privateKey, failed } = await openAny(key.key_id, wraps, secrets);
    if (!privateKey) {
      throw new Error(failed.length
        ? 'That does not unlock your messages.'
        : 'Your messages do not open with that yet. Use your recovery code, or your 12 words if this account has them.');
    }
    const missing = ['mnemonic', 'password'].filter(
      (m) => secretFor(m, secrets) && (!wraps[m] || failed.includes(m)),
    );
    if (missing.length) {
      const fresh = await Promise.all(missing.map((m) => wrapAccountKey(privateKey, key.key_id, m, secretFor(m, secrets))));
      await api.setWraps({ key_id: key.key_id, wraps: fresh, proof: await proofFrom(secrets) });
    }
    await keep(key.key_id, privateKey);
  });
}

// Shown once and never stored anywhere but the wrap it opens.
export const createRecoveryCode = (secrets) => exclusively(async () => {
  const { key, wraps } = await api.unlock(await proofFrom(secrets));
  if (!key) throw new Error('Unlock your messages first');
  const { privateKey } = await openAny(key.key_id, wraps, secrets);
  if (!privateKey) throw new Error('That does not unlock your messages.');
  const code = newRecoveryCode();
  const wrap = await wrapAccountKey(privateKey, key.key_id, 'recovery', recoveryCodeBytes(code));
  await api.setWraps({ key_id: key.key_id, wraps: [wrap], proof: await proofFrom(secrets) });
  return code;
});

// Right after signing in, while the secret is still at hand. Never throws: a
// sign-in must not fail over messages, which ask again when opened.
export async function unlockAfterSignIn(secrets) {
  try {
    if (await supported()) await unlock(secrets);
  } catch (err) {
    console.warn('Messages stay locked until unlocked by hand:', err.message);
  }
}
