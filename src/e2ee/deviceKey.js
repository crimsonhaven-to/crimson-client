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

// WebKit stores a CryptoKey only after sealing it with a master key from the
// app's keychain, which an iOS web view cannot always reach: the write throws,
// or the read comes back empty. The key then lasts as long as the page does.
let inMemory = null;

// { keyId, privateKey } or null.
export async function loadDeviceKey() {
  if (inMemory || !('indexedDB' in globalThis)) return inMemory;
  try {
    return (await run('readonly', (s) => s.get(RECORD))) ?? null;
  } catch {
    return null;
  }
}

export async function saveDeviceKey(keyId, privateKey) {
  inMemory = { keyId, privateKey };
  if (!('indexedDB' in globalThis)) return;
  await run('readwrite', (s) => s.put(inMemory, RECORD)).catch((err) => {
    console.warn('Messages stay unlocked only until the app closes:', err.message);
  });
}

export async function clearDeviceKey() {
  inMemory = null;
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
