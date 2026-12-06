// Per device, like the permission they depend on: a phone may pop up while the
// laptop stays quiet.
import { useSyncExternalStore } from 'react';

const KEY = 'crimson:message-popups';
const EVENT = 'crimson-message-popups';
const DEFAULTS = { enabled: false, previews: true, hintDismissed: false };

let cachedRaw;
let cached = DEFAULTS;

export function getNotifyPrefs() {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = { ...DEFAULTS, ...JSON.parse(raw || '{}') };
    } catch {
      cached = DEFAULTS;
    }
  }
  return cached;
}

export function setNotifyPrefs(patch) {
  localStorage.setItem(KEY, JSON.stringify({ ...getNotifyPrefs(), ...patch }));
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeNotifyPrefs(listener) {
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function useNotifyPrefs() {
  return useSyncExternalStore(subscribeNotifyPrefs, getNotifyPrefs);
}
