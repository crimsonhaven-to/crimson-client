// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  DecryptError, b64u, fromB64u, generateAccountKey, keyId, newRecoveryCode, openMessage,
  recoveryCodeBytes, sealMessage, unwrapAccountKey, wrapAccountKey,
} from './crypto';

const member = async () => {
  const key = await generateAccountKey();
  return { ...key, server: { key_id: key.keyId, public_key: b64u(key.publicKeyRaw) } };
};

const seal = (roomId, sender, recipients, content = { body: 'hi', attachment: null }) =>
  sealMessage({ roomId, sender, recipients: recipients.map((r) => r.server), content });

const open = (roomId, envelope, sender, me) =>
  openMessage({ roomId, envelope, senderPublicKey: sender.server.public_key, me });

describe('key ids', () => {
  // The same vectors as crimson-backend/tests/account_engine/test_keys_db.py.
  it('match the server', async () => {
    expect(await keyId(new Uint8Array(32))).toBe('66687aadf862bd776c8fc18b8e9f8e20');
    expect(await keyId(Uint8Array.from({ length: 32 }, (_, i) => i))).toBe('630dcd2966c4336691125448bbb25b4f');
    expect(b64u(Uint8Array.from({ length: 32 }, (_, i) => i))).toBe('AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8');
  });
});

describe('messages', () => {
  it('open for every member, the sender included', async () => {
    const [ray, ami, bo] = await Promise.all([member(), member(), member()]);
    const envelope = await seal(10, ray, [ray, ami, bo], { body: 'hello there', attachment: null });
    for (const me of [ray, ami, bo]) {
      expect(await open(10, envelope, ray, me)).toEqual({ body: 'hello there', attachment: null });
    }
  });

  it('have the exact sizes the server checks', async () => {
    const [ray, ami] = await Promise.all([member(), member()]);
    const envelope = await seal(1, ray, [ray, ami]);
    expect(envelope.nonce).toHaveLength(16);
    expect(Object.values(envelope.keys).every((w) => w.length === 80)).toBe(true);
    // Padded: a one-word message is as long as a 200-character one.
    const long = await seal(1, ray, [ray, ami], { body: 'x'.repeat(200), attachment: null });
    expect(fromB64u(envelope.ciphertext).length).toBe(256 + 16);
    expect(fromB64u(long.ciphertext).length).toBe(256 + 16);
  });

  it('do not open for someone who was not given the key', async () => {
    const [ray, ami, eve] = await Promise.all([member(), member(), member()]);
    const envelope = await seal(1, ray, [ray, ami]);
    await expect(open(1, envelope, ray, eve)).rejects.toBeInstanceOf(DecryptError);
    // Not even by copying a member's wrap under her own key id.
    const stolen = { ...envelope, keys: { [eve.keyId]: envelope.keys[ami.keyId] } };
    await expect(open(1, stolen, ray, eve)).rejects.toBeInstanceOf(DecryptError);
  });

  it('do not open after being moved to another room', async () => {
    const [ray, ami] = await Promise.all([member(), member()]);
    const envelope = await seal(1, ray, [ray, ami]);
    await expect(open(2, envelope, ray, ami)).rejects.toBeInstanceOf(DecryptError);
  });

  it('do not open when the text was changed', async () => {
    const [ray, ami] = await Promise.all([member(), member()]);
    const envelope = await seal(1, ray, [ray, ami]);
    const bytes = fromB64u(envelope.ciphertext);
    bytes[0] ^= 1;
    await expect(open(1, { ...envelope, ciphertext: b64u(bytes) }, ray, ami)).rejects.toBeInstanceOf(DecryptError);
  });

  it('do not open when attributed to another sender', async () => {
    const [ray, ami, bo] = await Promise.all([member(), member(), member()]);
    const envelope = await seal(1, ray, [ray, ami, bo]);
    // The server claims Bo sent it: Bo's key does not hash to the sender key.
    await expect(open(1, envelope, bo, ami)).rejects.toBeInstanceOf(DecryptError);
    // Nor can Bo forge one in Ray's name: he cannot make Ray's pair key with Ami.
    const forged = await seal(1, { ...bo, keyId: ray.keyId }, [ray, ami]);
    await expect(open(1, forged, ray, ami)).rejects.toBeInstanceOf(DecryptError);
  });

  it('refuse to seal past the size the server accepts', async () => {
    const [ray, ami] = await Promise.all([member(), member()]);
    await expect(seal(1, ray, [ray, ami], { body: 'x'.repeat(17000), attachment: null })).rejects.toThrow('too long');
  });
});

describe('account key wraps', () => {
  it('open with the right secret and only that', async () => {
    const key = await generateAccountKey();
    const seed = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const wrap = await wrapAccountKey(key.privateKey, key.keyId, 'mnemonic', seed);
    expect([wrap.salt.length, wrap.nonce.length, wrap.ciphertext.length]).toEqual([22, 16, 86]);
    const opened = await unwrapAccountKey(wrap, key.keyId, seed);
    expect(opened.extractable).toBe(false);
    await expect(unwrapAccountKey(wrap, key.keyId, new Uint8Array(32))).rejects.toBeInstanceOf(DecryptError);
  });

  it('are bound to their key id and method', async () => {
    const key = await generateAccountKey();
    const wrap = await wrapAccountKey(key.privateKey, key.keyId, 'password', 'correct horse');
    await expect(unwrapAccountKey(wrap, 'f'.repeat(32), 'correct horse')).rejects.toBeInstanceOf(DecryptError);
    const opened = await unwrapAccountKey(wrap, key.keyId, 'correct horse');
    // The unwrapped key really is the account key: it opens what was sealed to it.
    const other = await member();
    const owner = { server: { key_id: key.keyId, public_key: b64u(key.publicKeyRaw) } };
    const envelope = await seal(3, other, [other, owner]);
    expect(await open(3, envelope, other, { keyId: key.keyId, privateKey: opened })).toEqual({ body: 'hi', attachment: null });
  });
});

describe('recovery codes', () => {
  it('read back as typed, whatever the case or separators', () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{1,4}){6}$/);
    const bytes = recoveryCodeBytes(code);
    expect(bytes).toHaveLength(16);
    expect(recoveryCodeBytes(code.toLowerCase().replace(/-/g, ' '))).toEqual(bytes);
  });

  it('forgive the letters people confuse with digits', () => {
    const code = '0000-1111-0000-1111-0000-1111-00';
    expect(recoveryCodeBytes(code.replace(/0/g, 'O').replace(/1/g, 'l'))).toEqual(recoveryCodeBytes(code));
  });

  it('refuse what is not a code', () => {
    expect(recoveryCodeBytes('too short')).toBeNull();
    expect(recoveryCodeBytes('UUUU-UUUU-UUUU-UUUU-UUUU-UUUU-UU')).toBeNull();
  });
});
