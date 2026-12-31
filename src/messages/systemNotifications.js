// System popups on whatever this runs in: the desktop and Android apps through
// window.CrimsonNative.notifications, a browser through the Notification API.
// A click lands in onOpen's callback with the route to show.

import { isTvMode } from '../tv/mode';

const ICON = '/icons/android-chrome-192x192.png';
const nativeApi = () => window.CrimsonNative?.notifications;

export function systemNotificationsSupported() {
  if (isTvMode()) return false;
  return Boolean(nativeApi()) || 'Notification' in window;
}

// The apps can do more than a browser tab: keep checking while closed (Android)
// or stay alive in the tray (desktop). The settings say which.
export function platformKind() {
  const platform = window.CrimsonNative?.platform;
  if (!nativeApi()) return 'browser';
  return platform === 'android' || platform === 'ios' ? 'mobile' : 'desktop';
}

export function permissionState() {
  if (nativeApi()) return 'granted';
  return 'Notification' in window ? Notification.permission : 'denied';
}

export async function requestPermission() {
  const native = nativeApi();
  if (native) return native.requestPermission();
  if (!('Notification' in window)) return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function showSystemNotification({ title, text, route, tag }) {
  const native = nativeApi();
  if (native) return native.show(title, text, route);
  if (permissionState() !== 'granted') return undefined;
  // Chrome on Android only shows popups through a service worker.
  const registration = await navigator.serviceWorker?.getRegistration?.();
  if (registration) {
    return registration.showNotification(title, { body: text, tag, icon: ICON, data: { route } });
  }
  const popup = new Notification(title, { body: text, tag, icon: ICON });
  popup.onclick = () => {
    window.focus();
    popup.close();
    openListeners.forEach((listener) => listener(route));
  };
  return undefined;
}

const openListeners = new Set();

export function onNotificationOpen(listener) {
  const native = nativeApi();
  if (native) return native.onOpen(listener);
  const fromWorker = (event) => {
    if (event.data?.type === 'crimson-open-route') listener(event.data.route);
  };
  openListeners.add(listener);
  navigator.serviceWorker?.addEventListener('message', fromWorker);
  return () => {
    openListeners.delete(listener);
    navigator.serviceWorker?.removeEventListener('message', fromWorker);
  };
}

export function setAppBadge(count) {
  nativeApi()?.setBadge?.(count)?.catch?.(() => {});
}

// Android only: the app's own background check, every 15 minutes while closed.
export const backgroundChecks = {
  supported: () => Boolean(nativeApi()?.watch),
  start: (token, after, previews) => nativeApi().watch(token, after, previews),
  stop: () => nativeApi()?.unwatch?.() ?? Promise.resolve(),
  // The client and the background check share one "last shown" id, so neither
  // pops up what the other already did.
  sync: (id) => nativeApi()?.seen?.(id) ?? Promise.resolve(id),
};
