import { useEffect, useState } from 'react';

const TV_STORAGE_KEY = 'crimson:tv';
const TV_EVENT = 'crimson-tv';

export function nativePlatform() {
  return typeof window === 'undefined' ? null : window.CrimsonNative?.platform ?? null;
}

export function isTvMode() {
  if (typeof window === 'undefined') return false;
  if (nativePlatform() === 'androidtv') return true;
  try {
    return window.localStorage.getItem(TV_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function applyTvAttribute() {
  if (typeof document === 'undefined') return;
  if (isTvMode()) document.documentElement.dataset.tv = '';
  else delete document.documentElement.dataset.tv;
}

// The ?tv switch is read once at boot; flipping it under a running focus engine
// would strand the focused element outside the new scope.
export function initTvMode() {
  const param = new URLSearchParams(window.location.search).get('tv');
  if (param === '1') {
    try { window.localStorage.setItem(TV_STORAGE_KEY, '1'); } catch { /* storage blocked, the page flag still applies */ }
  } else if (param === '0') {
    try { window.localStorage.removeItem(TV_STORAGE_KEY); } catch { /* storage blocked, nothing to clear */ }
  }
  applyTvAttribute();
  return isTvMode();
}

// A native shell can announce its platform after boot, so the flag listens too.
export function useTvMode() {
  const [tv, setTv] = useState(isTvMode);
  useEffect(() => {
    applyTvAttribute();
    const sync = () => {
      applyTvAttribute();
      setTv(isTvMode());
    };
    window.addEventListener(TV_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TV_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return tv;
}
