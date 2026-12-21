import { beforeEach, describe, expect, it, vi } from 'vitest';

import { b64u, generateAccountKey, sealMessage } from '../e2ee/crypto';

const api = vi.hoisted(() => ({ send: vi.fn(), roomKeys: vi.fn() }));
const keyring = vi.hoisted(() => ({ currentKey: vi.fn() }));
vi.mock('./api', () => ({ messagesApi: api }));
vi.mock('../e2ee/keyring', () => keyring);

const {
  changedKeys, cleanCard, openForDisplay, openNotification, rememberKeys, sendSealed,
} = await import('./sealed');

const member = async (handle) => {
  const key = await generateAccountKey();
  return { handle, keyId: key.keyId, privateKey: key.privateKey, key_id: key.keyId, public_key: b64u(key.publicKeyRaw) };
};

let ray;
let ami;
let nextId = 100;

const sealedMessage = async (roomId, content, from = ami, to = [ray, ami]) => ({
  id: (nextId += 1),
  envelope: await sealMessage({ roomId, sender: from, recipients: to, content }),
  sender_public_key: from.public_key,
});

beforeEach(async () => {
  vi.clearAllMocks();
  localStorage.clear();
  [ray, ami] = await Promise.all([member('ray'), member('ami')]);
  keyring.currentKey.mockResolvedValue({ keyId: ray.keyId, privateKey: ray.privateKey });
});

describe('opening', () => {
  it('opens what was sent to this key', async () => {
    const shown = await openForDisplay(4, await sealedMessage(4, { body: 'hey', attachment: null }));
    expect([shown.body, shown.sealed]).toEqual(['hey', 'encrypted']);
  });

  it('marks what was not sent to this key, and what came before encryption', async () => {
    const elsewhere = await openForDisplay(4, await sealedMessage(4, { body: 'hey' }, ami, [ami]));
    expect([elsewhere.body, elsewhere.sealed]).toEqual(['', 'unreadable']);
    const old = await openForDisplay(4, { id: 1, body: 'from 2025', envelope: null });
    expect([old.body, old.sealed]).toEqual(['from 2025', 'plain']);
  });

  it('shows a locked message as locked, and opens it once unlocked', async () => {
    const message = await sealedMessage(4, { body: 'hey', attachment: null });
    keyring.currentKey.mockResolvedValueOnce(null);
    expect((await openForDisplay(4, message)).sealed).toBe('locked');
    expect((await openForDisplay(4, message)).body).toBe('hey');
  });

  it('keeps only a safe card from what the sender put in', async () => {
    const card = { kind: 'title', media: 'show', id: 1399, title: 'Thrones', poster: 'javascript:alert(1)' };
    const shown = await openForDisplay(4, await sealedMessage(4, { body: '', attachment: card }));
    expect(shown.attachment).toEqual({ ...card, poster: null });
  });
});

describe('cards', () => {
  it('drop anything that could route somewhere unexpected', () => {
    expect(cleanCard({ kind: 'title', media: 'admin', id: 1, title: 'x' })).toBeNull();
    expect(cleanCard({ kind: 'title', media: 'show', id: '1/../../admin', title: 'x' })).toBeNull();
    expect(cleanCard({ kind: 'song', token: '../admin', title: 'x' })).toBeNull();
    expect(cleanCard({ kind: 'song', token: '12.abc_DEF-1', title: 'Lemon', artists: ['Kenshi', 5] }))
      .toMatchObject({ kind: 'song', token: '12.abc_DEF-1', artists: ['Kenshi', ''], cover: null });
  });
});

describe('sending', () => {
  it('seals for every member and shows the message as sent', async () => {
    api.roomKeys.mockResolvedValue([ray, ami]);
    api.send.mockImplementation(async (roomId, envelope) => ({ id: 7, envelope, sender_public_key: ray.public_key }));
    const sent = await sendSealed(11, { body: 'hello', attachment: null });
    expect(sent).toMatchObject({ id: 7, body: 'hello', sealed: 'encrypted' });
    const envelope = api.send.mock.calls[0][1];
    expect(Object.keys(envelope.keys).sort()).toEqual([ray.keyId, ami.keyId].sort());
    expect(JSON.stringify(envelope)).not.toContain('hello');
  });

  it('retries once with fresh keys when the room moved on', async () => {
    const bo = await member('bo');
    api.roomKeys.mockResolvedValueOnce([ray, ami]).mockResolvedValueOnce([ray, ami, bo]);
    api.send
      .mockRejectedValueOnce(Object.assign(new Error('changed'), { status: 409 }))
      .mockResolvedValueOnce({ id: 8 });
    await sendSealed(12, { body: 'hi all', attachment: null });
    expect(Object.keys(api.send.mock.calls[1][1].keys)).toHaveLength(3);
  });

  it('refuses while a member has no key, after checking again', async () => {
    api.roomKeys.mockResolvedValue([ray, { handle: 'ami', key_id: null, public_key: null }]);
    await expect(sendSealed(13, { body: 'hi', attachment: null })).rejects.toThrow('@ami has not set up');
    expect(api.roomKeys).toHaveBeenCalledTimes(2);
    expect(api.send).not.toHaveBeenCalled();
  });

  it('refuses while locked', async () => {
    keyring.currentKey.mockResolvedValueOnce(null);
    await expect(sendSealed(14, { body: 'hi', attachment: null })).rejects.toThrow('Unlock');
  });
});

describe('popups', () => {
  it('read like any other message once opened here', async () => {
    const message = await sealedMessage(5, { body: 'see you at 8', attachment: null });
    const popup = await openNotification({
      ...message, room_id: 5, kind: 'group', sender: 'Ami', title: 'Gang', text: 'Ami: New message',
    });
    expect(popup.text).toBe('Ami: see you at 8');
  });

  it('keep the server wording when this key cannot open them', async () => {
    const message = await sealedMessage(5, { body: 'secret' }, ami, [ami]);
    const popup = await openNotification({ ...message, room_id: 5, kind: 'direct', text: 'New message' });
    expect(popup.text).toBe('New message');
  });
});

describe('security codes', () => {
  it('point out a key that changed since it was first seen', () => {
    rememberKeys([{ handle: 'ami', key_id: 'a'.repeat(32) }]);
    expect(changedKeys([{ handle: 'ami', key_id: 'a'.repeat(32) }])).toEqual([]);
    expect(changedKeys([{ handle: 'ami', key_id: 'b'.repeat(32) }, { handle: 'bo', key_id: 'c'.repeat(32) }])).toEqual(['ami']);
  });
});
