// Messages as the chat shows them: opened with this device's key, or marked
// for why they cannot be. Every message gets `sealed`:
//   'encrypted'  opened, and end-to-end encrypted
//   'plain'      sent before encryption, so the server could read it
//   'locked'     this device has not unlocked its key yet
//   'unreadable' not sent to this key (before you joined, or before a key reset)
import { DecryptError, openMessage, sealMessage } from '../e2ee/crypto';
import { currentKey } from '../e2ee/keyring';
import { messagesApi } from './api';

const MAX_BODY = 2000;
const MEDIA = new Set(['anime', 'show', 'movie', 'manga']);
const SONG_TOKEN = /^\d+\.[\w-]{1,200}$/;

// Message ids are unique across rooms, so one cache serves every chat. It holds
// plaintext, so it goes when the account does.
const opened = new Map();
window.addEventListener('crimson-auth', () => opened.clear());

const https = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// A card arrives as whatever the sender's device put in it, unchecked by the
// server, so only the fields the UI uses survive, and only in a safe shape.
export function cleanCard(card) {
  if (!card || typeof card !== 'object') return null;
  if (card.kind === 'song' && SONG_TOKEN.test(card.token)) {
    return {
      kind: 'song',
      token: card.token,
      title: text(card.title, 300),
      artists: Array.isArray(card.artists) ? card.artists.map((a) => text(a, 200)).slice(0, 20) : [],
      album: text(card.album, 300),
      duration_ms: Number.isFinite(card.duration_ms) ? card.duration_ms : null,
      cover: https(card.cover),
    };
  }
  if (card.kind === 'title' && MEDIA.has(card.media) && Number.isInteger(card.id) && card.id > 0) {
    return { kind: 'title', media: card.media, id: card.id, title: text(card.title, 300), poster: https(card.poster) };
  }
  return null;
}

export async function openForDisplay(roomId, message) {
  if (!message) return message;
  if (!message.envelope) return { ...message, sealed: 'plain' };
  const hit = opened.get(message.id);
  if (hit) return { ...message, ...hit };
  const me = await currentKey();
  if (!me) return { ...message, body: '', attachment: null, sealed: 'locked' };
  let result;
  try {
    const content = await openMessage({
      roomId, envelope: message.envelope, senderPublicKey: message.sender_public_key, me,
    });
    result = { body: text(content?.body, MAX_BODY), attachment: cleanCard(content?.attachment), sealed: 'encrypted' };
  } catch (err) {
    if (!(err instanceof DecryptError)) throw err;
    result = { body: '', attachment: null, sealed: 'unreadable' };
  }
  opened.set(message.id, result);
  return { ...message, ...result };
}

export const openRooms = (rooms) => Promise.all(rooms.map(async (room) => ({
  ...room, last_message: await openForDisplay(room.id, room.last_message),
})));

// --- sending ---------------------------------------------------------------
const roomKeys = new Map();

async function keysFor(roomId, fresh) {
  if (fresh || !roomKeys.has(roomId)) roomKeys.set(roomId, await messagesApi.roomKeys(roomId));
  return roomKeys.get(roomId);
}

// `content` is { body, attachment }. The server answers 409 when the room's
// members or keys moved on since they were fetched, so that is retried once
// with fresh keys before it is shown.
export async function sendSealed(roomId, content) {
  const me = await currentKey();
  if (!me) throw new Error('Unlock your messages first.');
  for (let attempt = 0; ; attempt += 1) {
    const members = await keysFor(roomId, attempt > 0);
    const missing = members.find((m) => !m.key_id);
    if (missing && attempt === 0) continue;
    if (missing) {
      throw new Error(`@${missing.handle} has not set up encrypted messages yet. They can once they sign in again.`);
    }
    const envelope = await sealMessage({ roomId, sender: me, recipients: members, content });
    try {
      const message = await messagesApi.send(roomId, envelope);
      const result = { body: content.body, attachment: content.attachment, sealed: 'encrypted' };
      opened.set(message.id, result);
      return { ...message, ...result };
    } catch (err) {
      if (err.status !== 409 || attempt > 0) throw err;
    }
  }
}

// --- popups --------------------------------------------------------------------
const NOTIFICATION_TEXT = 140;

const cardText = (card) => (card.kind === 'song' ? `Sent a song: ${card.title}` : `Sent ${card.title}`);

// The server words a popup "New message" for an encrypted one, since that is
// all it knows. With the key here, it reads like any other.
export async function openNotification(message) {
  if (!message.envelope) return message;
  const shown = await openForDisplay(message.room_id, {
    id: message.id, envelope: message.envelope, sender_public_key: message.sender_public_key,
  });
  if (shown.sealed !== 'encrypted') return message;
  let line = shown.body || (shown.attachment ? cardText(shown.attachment) : '');
  if (!line) return message;
  if (message.kind === 'group') line = `${message.sender}: ${line}`;
  if (line.length > NOTIFICATION_TEXT) line = `${line.slice(0, NOTIFICATION_TEXT - 1).trimEnd()}…`;
  return { ...message, text: line };
}

// --- security codes ------------------------------------------------------------
// Trust on first use: the first key seen for a handle is remembered, and a
// different one later is pointed out, since that is what a swapped key looks like.
const SEEN = 'crimson:e2ee:seenKeys';

const seenKeys = () => {
  try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch { return {}; }
};

export function changedKeys(members) {
  const seen = seenKeys();
  return members.filter((m) => m.key_id && seen[m.handle] && seen[m.handle] !== m.key_id).map((m) => m.handle);
}

export function rememberKeys(members) {
  const seen = seenKeys();
  for (const m of members) if (m.key_id) seen[m.handle] = m.key_id;
  localStorage.setItem(SEEN, JSON.stringify(seen));
}
