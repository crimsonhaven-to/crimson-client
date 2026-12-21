// The cryptography of end-to-end encrypted messages, and nothing else: no
// network, no storage, no React. crimson-backend/docs/e2ee.md is the scheme this
// implements. Everything is WebCrypto, so private keys can stay non-extractable.
//
// Every string fed to HKDF or used as associated data starts with VERSION, so a
// value made for one purpose can never be accepted for another.

const subtle = () => globalThis.crypto.subtle;
const utf8 = new TextEncoder();
const fromUtf8 = new TextDecoder();

export const VERSION = 'crimson-e2ee-v1';
export const PBKDF2_ITERATIONS = 600_000;
// Hides how long a message is to anyone who can see its size, the server
// included. The server refuses anything past MAX_PLAINTEXT.
const PAD_TO = 256;
export const MAX_PLAINTEXT = 16384;

export class DecryptError extends Error {}

// --- encoding --------------------------------------------------------------
export function b64u(bytes) {
  let binary = '';
  for (const b of new Uint8Array(bytes)) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// The first 16 bytes of the raw public key's SHA-256, in hex. The server derives
// the same (account_engine/keys_db.py), and both are pinned to one test vector.
export async function keyId(publicKeyRaw) {
  return hex(await subtle().digest('SHA-256', publicKeyRaw)).slice(0, 32);
}

// What two members compare to know nobody swapped a key in between.
export const securityCode = (id) => id.match(/.{4}/g).join(' ');

// --- account key -------------------------------------------------------------
export async function generateAccountKey() {
  const pair = await subtle().generateKey({ name: 'X25519' }, true, ['deriveBits']);
  const publicKeyRaw = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
  return { privateKey: pair.privateKey, publicKeyRaw, keyId: await keyId(publicKeyRaw) };
}

const importPublicKey = (raw) => subtle().importKey('raw', raw, { name: 'X25519' }, true, []);

async function hkdfKey(ikm, salt, info, usages) {
  const base = await subtle().importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8.encode(info) },
    base, { name: 'AES-GCM', length: 256 }, false, usages,
  );
}

// The key a wrap is sealed under. The mnemonic and recovery code are already
// high-entropy, so HKDF is enough; a password needs the slow PBKDF2.
async function wrappingKey(method, secret, salt) {
  const usages = ['wrapKey', 'unwrapKey'];
  if (method === 'password') {
    const base = await subtle().importKey('raw', utf8.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
      base, { name: 'AES-GCM', length: 256 }, false, usages,
    );
  }
  return hkdfKey(secret, salt, `${VERSION}/wrap/${method}`, usages);
}

const wrapAad = (id, method) => utf8.encode(`${VERSION}/account-key/${id}/${method}`);

// `secret` is the 32-byte mnemonic seed, the recovery code's bytes, or the
// password string, matching `method`.
export async function wrapAccountKey(privateKey, id, method, secret) {
  const salt = random(16);
  const nonce = random(12);
  const key = await wrappingKey(method, secret, salt);
  const ciphertext = await subtle().wrapKey(
    'pkcs8', privateKey, key, { name: 'AES-GCM', iv: nonce, additionalData: wrapAad(id, method) },
  );
  return { method, salt: b64u(salt), nonce: b64u(nonce), ciphertext: b64u(ciphertext) };
}

// Throws DecryptError for a wrong secret. `extractable` only for adding another
// wrap; the copy a device keeps can never be read back out.
export async function unwrapAccountKey(wrap, id, secret, { extractable = false } = {}) {
  const key = await wrappingKey(wrap.method, secret, fromB64u(wrap.salt));
  try {
    return await subtle().unwrapKey(
      'pkcs8', fromB64u(wrap.ciphertext), key,
      { name: 'AES-GCM', iv: fromB64u(wrap.nonce), additionalData: wrapAad(id, wrap.method) },
      { name: 'X25519' }, extractable, ['deriveBits'],
    );
  } catch {
    throw new DecryptError('That does not unlock this key');
  }
}

// PKCS#8, for a store that keeps bytes rather than CryptoKeys (the iOS Keychain).
export const exportPrivateKey = async (privateKey) => new Uint8Array(await subtle().exportKey('pkcs8', privateKey));

// A key that is usable, but never readable back out.
export const importPrivateKey = (pkcs8) => subtle().importKey('pkcs8', pkcs8, { name: 'X25519' }, false, ['deriveBits']);

export const nonExtractable = async (privateKey) => importPrivateKey(await exportPrivateKey(privateKey));

// --- recovery code -----------------------------------------------------------
// Crockford base32: no I, L, O or U, so it reads back without guessing.
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newRecoveryCode() {
  const bytes = random(16);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) out += BASE32[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g).join('-');
}

// The 16 bytes behind a code as a person typed it back, or null.
export function recoveryCodeBytes(typed) {
  const clean = typed.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  if (clean.length !== 26) return null;
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const c of clean) {
    const v = BASE32.indexOf(c);
    if (v < 0) return null;
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes.slice(0, 16));
}

// --- messages ----------------------------------------------------------------
const messageAad = (roomId, senderKeyId) => utf8.encode(`${VERSION}/message/${roomId}/${senderKeyId}`);
const messageKeyInfo = (roomId, senderKeyId, recipientKeyId) =>
  `${VERSION}/message-key/${roomId}/${senderKeyId}/${recipientKeyId}`;

// The key that carries one message's key from one member to another. Salted with
// the message nonce, so it is never the same for two messages.
async function pairKey(myPrivateKey, theirPublicRaw, nonce, info, usages) {
  const shared = await subtle().deriveBits(
    { name: 'X25519', public: await importPublicKey(theirPublicRaw) }, myPrivateKey, 256,
  );
  return hkdfKey(shared, nonce, info, usages);
}

function pad(bytes) {
  const size = Math.ceil((bytes.length + 1) / PAD_TO) * PAD_TO;
  if (size > MAX_PLAINTEXT) throw new Error('That message is too long to send');
  const out = new Uint8Array(size).fill(0x20);
  out.set(bytes);
  return out;
}

// `recipients` are every member of the room, the sender included, as the server
// lists them: { key_id, public_key }.
export async function sealMessage({ roomId, sender, recipients, content }) {
  const messageKeyRaw = random(32);
  const nonce = random(12);
  const messageKey = await subtle().importKey('raw', messageKeyRaw, 'AES-GCM', false, ['encrypt']);
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: messageAad(roomId, sender.keyId) },
    messageKey, pad(utf8.encode(JSON.stringify(content))),
  );
  const keys = {};
  for (const r of recipients) {
    const info = messageKeyInfo(roomId, sender.keyId, r.key_id);
    const carrier = await pairKey(sender.privateKey, fromB64u(r.public_key), nonce, info, ['encrypt']);
    const wrapNonce = random(12);
    const wrapped = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: wrapNonce }, carrier, messageKeyRaw));
    const both = new Uint8Array(12 + wrapped.length);
    both.set(wrapNonce);
    both.set(wrapped, 12);
    keys[r.key_id] = b64u(both);
  }
  return { v: 1, sender_key: sender.keyId, nonce: b64u(nonce), ciphertext: b64u(ciphertext), keys };
}

// Throws DecryptError when this key was not given the message, or anything was
// changed on the way: the text, the room, the sender or the key it claims.
export async function openMessage({ roomId, envelope, senderPublicKey, me }) {
  const mine = envelope?.keys?.[me.keyId];
  if (!mine || !senderPublicKey) throw new DecryptError('Not sent to this key');
  const senderRaw = fromB64u(senderPublicKey);
  if ((await keyId(senderRaw)) !== envelope.sender_key) throw new DecryptError('Sender key mismatch');
  const nonce = fromB64u(envelope.nonce);
  const both = fromB64u(mine);
  try {
    const info = messageKeyInfo(roomId, envelope.sender_key, me.keyId);
    const carrier = await pairKey(me.privateKey, senderRaw, nonce, info, ['decrypt']);
    const messageKeyRaw = await subtle().decrypt({ name: 'AES-GCM', iv: both.slice(0, 12) }, carrier, both.slice(12));
    const messageKey = await subtle().importKey('raw', messageKeyRaw, 'AES-GCM', false, ['decrypt']);
    const plain = await subtle().decrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: messageAad(roomId, envelope.sender_key) },
      messageKey, fromB64u(envelope.ciphertext),
    );
    return JSON.parse(fromUtf8.decode(plain));
  } catch {
    throw new DecryptError('This message could not be decrypted');
  }
}

export async function supported() {
  try {
    await subtle().generateKey({ name: 'X25519' }, false, ['deriveBits']);
    return true;
  } catch {
    return false;
  }
}
