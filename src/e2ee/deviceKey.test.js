import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { b64u, exportPrivateKey, generateAccountKey } from './crypto';

// An IndexedDB whose store keeps records, or refuses to clone a CryptoKey the
// way an iOS web view without its keychain does.
function fakeIndexedDb({ refusesKeys }) {
  const records = new Map();
  const request = (run) => {
    const req = {};
    queueMicrotask(() => { req.result = run(); req.onsuccess?.(); });
    return req;
  };
  const store = {
    get: (k) => ({ result: records.get(k) }),
    delete: (k) => ({ result: records.delete(k) }),
    put: (v, k) => {
      if (refusesKeys) throw new DOMException('The object can not be cloned.', 'DataCloneError');
      records.set(k, v);
      return { result: k };
    },
  };
  const conn = {
    close: () => {},
    transaction: () => {
      const tx = { objectStore: () => store };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    },
  };
  return { open: () => request(() => conn) };
}

// What the iOS app's Keychain bridge (DeviceKeys.swift) would hold.
function fakeKeychain() {
  let item = null;
  return {
    load: vi.fn(async () => item),
    save: vi.fn(async (keyId, pkcs8) => { item = { keyId, pkcs8 }; }),
    clear: vi.fn(async () => { item = null; }),
  };
}

async function freshModule({ refusesKeys = false, keychain = null } = {}) {
  vi.resetModules();
  vi.stubGlobal('indexedDB', fakeIndexedDb({ refusesKeys }));
  window.CrimsonNative = keychain ? { deviceKey: keychain } : undefined;
  return import('./deviceKey');
}

const samePrivateKey = async (a, b) => {
  const other = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const derive = (k) => crypto.subtle.deriveBits({ name: 'X25519', public: other.publicKey }, k, 256);
  return b64u(await derive(a)) === b64u(await derive(b));
};

describe('device key', () => {
  let key;

  beforeEach(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    key = await generateAccountKey();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.CrimsonNative;
  });

  it('keeps a non-extractable copy where IndexedDB stores it', async () => {
    const { saveDeviceKey, loadDeviceKey } = await freshModule();
    await saveDeviceKey(key.keyId, key.privateKey);
    const loaded = await loadDeviceKey();
    expect(loaded.keyId).toBe(key.keyId);
    expect(loaded.privateKey.extractable).toBe(false);
    expect(await samePrivateKey(loaded.privateKey, key.privateKey)).toBe(true);
  });

  it('keeps the key for the page when IndexedDB refuses it', async () => {
    const { saveDeviceKey, loadDeviceKey } = await freshModule({ refusesKeys: true });
    await expect(saveDeviceKey(key.keyId, key.privateKey)).resolves.toBeUndefined();
    expect((await loadDeviceKey()).keyId).toBe(key.keyId);
  });

  it('forgets the kept key when cleared', async () => {
    const { saveDeviceKey, loadDeviceKey, clearDeviceKey } = await freshModule({ refusesKeys: true });
    await saveDeviceKey(key.keyId, key.privateKey);
    await clearDeviceKey();
    expect(await loadDeviceKey()).toBeNull();
  });

  it('keeps the key in the Keychain where the app offers one', async () => {
    const keychain = fakeKeychain();
    const first = await freshModule({ keychain });
    await first.saveDeviceKey(key.keyId, key.privateKey);
    expect(keychain.save).toHaveBeenCalledWith(key.keyId, b64u(await exportPrivateKey(key.privateKey)));

    // The app was closed: a fresh page imports the key from the Keychain.
    const reopened = await freshModule({ keychain });
    const loaded = await reopened.loadDeviceKey();
    expect(loaded.keyId).toBe(key.keyId);
    expect(loaded.privateKey.extractable).toBe(false);
    expect(await samePrivateKey(loaded.privateKey, key.privateKey)).toBe(true);
  });

  it('clears the Keychain on sign-out', async () => {
    const keychain = fakeKeychain();
    const { saveDeviceKey, clearDeviceKey } = await freshModule({ keychain });
    await saveDeviceKey(key.keyId, key.privateKey);
    await clearDeviceKey();
    expect(await (await freshModule({ keychain })).loadDeviceKey()).toBeNull();
  });
});
