// Mounted once for a signed-in member. Checks for new messages while the app
// runs, also in the background, and shows each as a toast while the app is in
// front, or as a system popup when it is not and popups are on.
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, X } from 'lucide-react';

import { useProfile } from '../account/profile';
import { messagesApi } from './api';
import { useNotifyPrefs } from './notifyPrefs';
import { openRoomIdOf, popupsFor } from './popups';
import { openNotification } from './sealed';
import {
  backgroundChecks, onNotificationOpen, setAppBadge, showSystemNotification,
} from './systemNotifications';
import { refreshUnread, useUnreadCount } from './unread';
import { useTvMode } from '../tv/mode';

// Background tabs throttle timers to about once a minute anyway.
const CHECK_MS = 30000;
const TOAST_MS = 6000;
const MAX_TOASTS = 3;

const inFront = () => document.visibilityState === 'visible' && document.hasFocus();

export default function MessageNotifier() {
  const handle = useProfile()?.handle;
  const tv = useTvMode();
  const prefs = useNotifyPrefs();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const unread = useUnreadCount();
  const [toasts, setToasts] = useState([]);

  // The check outlives renders, so it reads these through refs.
  const latest = useRef({ prefs, pathname });
  useEffect(() => { latest.current = { prefs, pathname }; });

  useEffect(() => { if (!tv) setAppBadge(unread); }, [tv, unread]);
  useEffect(() => (tv ? undefined : onNotificationOpen((route) => navigate(route))), [tv, navigate]);

  useEffect(() => {
    if (!handle || tv) return undefined;
    let after = null;
    let live = true;

    const deliver = (messages) => {
      const front = inFront();
      const popups = popupsFor(messages, {
        openRoomId: front ? openRoomIdOf(latest.current.pathname) : null,
        previews: latest.current.prefs.previews,
      });
      if (front) {
        const until = Date.now() + TOAST_MS;
        setToasts((prev) => [
          ...prev.filter((t) => !popups.some((p) => p.tag === t.tag)),
          ...popups.map((p) => ({ ...p, until })),
        ].slice(-MAX_TOASTS));
      } else if (latest.current.prefs.enabled) {
        popups.forEach((p) => showSystemNotification(p).catch(() => {}));
      }
    };

    const check = async () => {
      try {
        if (after !== null) after = await backgroundChecks.sync(after);
        const { messages, latest_id: newest } = await messagesApi.newMessages(after ?? undefined);
        if (!live) return;
        if (after !== null && messages.length) {
          // The server can only word an encrypted message "New message".
          deliver(latest.current.prefs.previews ? await Promise.all(messages.map(openNotification)) : messages);
          refreshUnread();
        }
        after = await backgroundChecks.sync(Math.max(after ?? 0, newest));
      } catch {
        // The next check tries again.
      }
    };

    check();
    const timer = setInterval(check, CHECK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [handle, tv]);

  // Android keeps checking every 15 minutes while the app is closed. Minting a
  // token replaces the last one, so doing it on every start is safe.
  useEffect(() => {
    if (!handle || tv || !backgroundChecks.supported()) return undefined;
    if (!prefs.enabled) {
      backgroundChecks.stop().catch(() => {});
      return undefined;
    }
    let live = true;
    (async () => {
      const token = await messagesApi.mintNotifyToken();
      const { latest_id: newest } = await messagesApi.newMessages();
      if (live) await backgroundChecks.start(token, await backgroundChecks.sync(newest), prefs.previews);
    })().catch(() => {});
    return () => { live = false; };
  }, [handle, tv, prefs.enabled, prefs.previews]);

  useEffect(() => {
    if (!toasts.length) return undefined;
    const next = Math.min(...toasts.map((t) => t.until)) - Date.now();
    const timer = setTimeout(() => setToasts((prev) => prev.filter((t) => t.until > Date.now())), Math.max(next, 0));
    return () => clearTimeout(timer);
  }, [toasts]);

  const dismiss = (tag) => setToasts((prev) => prev.filter((t) => t.tag !== tag));

  if (tv || !toasts.length) return null;
  return (
    <div className="fixed top-[calc(5rem+env(safe-area-inset-top))] right-4 z-[70] w-[min(22rem,calc(100%-2rem))] space-y-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.tag} className="flex items-start gap-3 p-3.5 rounded-2xl bg-crimson-950/95 backdrop-blur-xl border border-crimson-800/70 shadow-2xl">
          <button onClick={() => { dismiss(t.tag); navigate(t.route); }} className="min-w-0 flex-grow flex items-start gap-3 text-left">
            <span className="p-2 rounded-xl bg-crimson-600/20 text-crimson-400 flex-shrink-0">
              <MessageCircle className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-black text-crimson-50">{t.title}</span>
              <span className="block text-xs text-crimson-300 line-clamp-2 wrap-anywhere">{t.text}</span>
            </span>
          </button>
          <button onClick={() => dismiss(t.tag)} aria-label="Dismiss" className="p-1 rounded-lg text-crimson-400 hover:text-crimson-100 flex-shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
