// This device's copy of the unlocked account key, kept in IndexedDB as a
// non-extractable CryptoKey: the page can use it, but no script, this one
// included, can read the key itself back out. Signing out deletes it.
import { SESSION_KEY } from '../api/client';

const DB = 'crimson-e2ee';
const STORE = 'keys';
const RECORD = 'device';

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const conn = await db();
  try {
    return await new Promise((resolve, reject) => {
      const tx = conn.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    conn.close();
  }
}

// { keyId, privateKey } or null.
export async function loadDeviceKey() {
  if (!('indexedDB' in globalThis)) return null;
  try {
    return (await run('readonly', (s) => s.get(RECORD))) ?? null;
  } catch {
    return null;
  }
}

export const saveDeviceKey = (keyId, privateKey) =>
  run('readwrite', (s) => s.put({ keyId, privateKey }, RECORD));

export async function clearDeviceKey() {
  if (!('indexedDB' in globalThis)) return;
  await run('readwrite', (s) => s.delete(RECORD)).catch(() => {});
}

// The key belongs to whoever is signed in, so it goes the moment nobody is,
// whether by signing out, a revoked session, or another tab doing either.
function forgetWhenSignedOut() {
  if (!localStorage.getItem(SESSION_KEY)) clearDeviceKey();
}
window.addEventListener('crimson-auth', forgetWhenSignedOut);
window.addEventListener('storage', forgetWhenSignedOut);
