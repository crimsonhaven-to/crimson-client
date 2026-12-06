import { messagesApi } from './api';
import { setNotifyPrefs } from './notifyPrefs';
import { backgroundChecks, requestPermission } from './systemNotifications';

export function openRoomIdOf(pathname) {
  return pathname.match(/^\/messages\/(\d+)/)?.[1] ?? null;
}

// One popup per chat, for its newest message, and none for the chat already on
// screen. Each chat's popup replaces its last one (same tag) instead of stacking.
export function popupsFor(messages, { openRoomId, previews }) {
  const newest = new Map();
  for (const m of messages) {
    if (String(m.room_id) !== String(openRoomId)) newest.set(m.room_id, m);
  }
  return [...newest.values()].map((m) => ({
    id: m.id,
    title: m.title,
    text: previews ? m.text : 'New message',
    route: `/messages/${m.room_id}`,
    tag: `crimson-room-${m.room_id}`,
  }));
}

export async function turnOnPopups() {
  if (!(await requestPermission())) return false;
  setNotifyPrefs({ enabled: true });
  return true;
}

// The notify token goes too, so a phone that stops checking holds nothing usable.
export async function turnOffPopups() {
  setNotifyPrefs({ enabled: false });
  if (!backgroundChecks.supported()) return;
  await backgroundChecks.stop().catch(() => {});
  await messagesApi.revokeNotifyToken().catch(() => {});
}
