import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const key = { keyId: 'abc', privateKey: { type: 'private' } };

async function freshModule(refusesKeys) {
  vi.resetModules();
  vi.stubGlobal('indexedDB', fakeIndexedDb({ refusesKeys }));
  return import('./deviceKey');
}

describe('device key', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the key where IndexedDB stores it', async () => {
    const { saveDeviceKey, loadDeviceKey } = await freshModule(false);
    await saveDeviceKey(key.keyId, key.privateKey);
    expect(await loadDeviceKey()).toEqual(key);
  });

  it('keeps the key for the page when IndexedDB refuses it', async () => {
    const { saveDeviceKey, loadDeviceKey } = await freshModule(true);
    await expect(saveDeviceKey(key.keyId, key.privateKey)).resolves.toBeUndefined();
    expect(await loadDeviceKey()).toEqual(key);
  });

  it('forgets the kept key when cleared', async () => {
    const { saveDeviceKey, loadDeviceKey, clearDeviceKey } = await freshModule(true);
    await saveDeviceKey(key.keyId, key.privateKey);
    await clearDeviceKey();
    expect(await loadDeviceKey()).toBeNull();
  });
});
