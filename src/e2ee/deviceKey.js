// This device's copy of the unlocked account key, kept as a non-extractable
// CryptoKey: the page can use it, but no script, this one included, can read
// the key itself back out. Signing out deletes it.
//
// It lives in IndexedDB, except in the iOS app: WebKit stores a CryptoKey only
// after sealing it with a master key from the app's keychain, which the app's
// web view cannot reach. That app keeps the key's bytes in the Keychain itself
// (window.CrimsonNative.deviceKey), and the page imports them on every start.
import { SESSION_KEY } from '../api/client';
import { b64u, exportPrivateKey, fromB64u, importPrivateKey, nonExtractable } from './crypto';

const DB = 'crimson-e2ee';
const STORE = 'keys';
const RECORD = 'device';

const keychain = () => window.CrimsonNative?.deviceKey;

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

// The key as last saved or loaded, which also keeps messages unlocked for as
// long as the page lives where neither store takes it.
let inMemory = null;

async function loadFromKeychain() {
  const stored = await keychain().load();
  return stored && { keyId: stored.keyId, privateKey: await importPrivateKey(fromB64u(stored.pkcs8)) };
}

// { keyId, privateKey } or null.
export async function loadDeviceKey() {
  if (inMemory) return inMemory;
  try {
    if (keychain()) {
      inMemory = await loadFromKeychain();
      return inMemory;
    }
    if (!('indexedDB' in globalThis)) return null;
    return (await run('readonly', (s) => s.get(RECORD))) ?? null;
  } catch {
    return null;
  }
}

// `privateKey` must be extractable, for the Keychain; the copy kept anywhere
// else is not.
export async function saveDeviceKey(keyId, privateKey) {
  inMemory = { keyId, privateKey: await nonExtractable(privateKey) };
  try {
    if (keychain()) await keychain().save(keyId, b64u(await exportPrivateKey(privateKey)));
    else if ('indexedDB' in globalThis) await run('readwrite', (s) => s.put(inMemory, RECORD));
  } catch (err) {
    console.warn('Messages stay unlocked only until the app closes:', err.message);
  }
}

// Never throws: signing out must not fail over a key that is already gone.
export async function clearDeviceKey() {
  inMemory = null;
  try {
    if (keychain()) await keychain().clear();
    else if ('indexedDB' in globalThis) await run('readwrite', (s) => s.delete(RECORD));
  } catch {
    // Nothing left to forget.
  }
}

// The key belongs to whoever is signed in, so it goes the moment nobody is,
// whether by signing out, a revoked session, or another tab doing either.
function forgetWhenSignedOut() {
  if (!localStorage.getItem(SESSION_KEY)) clearDeviceKey();
}
window.addEventListener('crimson-auth', forgetWhenSignedOut);
window.addEventListener('storage', forgetWhenSignedOut);
