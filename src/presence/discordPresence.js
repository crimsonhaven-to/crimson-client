import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pageScene } from './pages';
import { getPlaybackPrefs } from '../account/playbackPrefs';
import { currentTrack, getState as getPlayerState, subscribe as subscribeToPlayer } from '../music/player';

// Discord rejects WebSockets from the site, so browser users need the local
// presence helper. The desktop app forwards the same activity over IPC.

// Public by design: it only selects whose name and uploaded art the card shows.
const DISCORD_CLIENT_ID = '1519351546297712792';

// Keys uploaded under the app's Rich Presence > Art Assets.
const LARGE_IMAGE = 'crimson';
const SMALL_IMAGE = 'lumi_cuty';
const LARGE_TEXT = "Crimson Haven · Luminas' sanctuary";
const SMALL_TEXT = 'Luminas Crimsonveil ( ^ . ^ )';

// Discord allows at most two buttons.
const BUTTONS = [
  { label: 'Website', url: 'https://crimsonhaven.org' },
  { label: 'GitLab', url: 'https://gitlab.ramon.moe/crimsonhaven-to' },
];

// Discord's local RPC server binds the first free port in this range at startup.
const RPC_PORTS = [6463, 6464, 6465, 6466, 6467, 6468, 6469, 6470, 6471, 6472];

// Discord caps details/state at 128 chars.
const clamp = (s) => (s && s.length > 128 ? `${s.slice(0, 127)}…` : s);

// The RPC schema requires a pid and the browser has none. Discord only uses it to
// auto-clear when the process vanishes, so a stable random stand-in is fine.
const PID = Math.floor(Math.random() * 1_000_000);
const nonce = () =>
  (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);

// A suspended route can stay mounted while a different page is visible.
// Layout effects release its title as soon as React hides it.
let media = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function useMediaActivity(kind, title, state) {
  useLayoutEffect(() => {
    if (!title) return;
    const startedAt = kind === 'overview' ? undefined : Date.now();
    media = { kind, title, state, startedAt };
    emit();
    return () => {
      media = null;
      emit();
    };
  }, [kind, title, state]);
}

const overviewStates = {
  movie: 'Weighing a crimson feature',
  anime: 'Tracing an inked saga',
  show: 'Surveying a serial saga',
  manga: 'Leafing through the chapters',
  local: 'Exploring the Local Vault',
};

export function useOverviewActivity(title, mediaKind) {
  useMediaActivity('overview', title, overviewStates[mediaKind]);
}

// `startedAt` is when the song would have started had it played straight
// through, which is what Discord's progress bar counts from.
export function musicScene(player, now = Date.now()) {
  const track = currentTrack(player);
  if (!track || !player.playing) return null;
  const duration = Number.isFinite(player.duration) && player.duration > 0
    ? player.duration
    : track.duration_ms / 1000;
  return {
    kind: 'music',
    id: track.id,
    title: track.title,
    artists: (track.artists || []).join(', '),
    album: track.album || '',
    cover: track.cover_url || null,
    startedAt: Math.round(now - player.currentTime * 1000),
    duration,
  };
}

// The player reports its position four times a second; Discord only needs to
// hear about a new song, a pause, or a seek. A drift under two seconds is the
// clock, not a seek.
export function sameMusic(a, b) {
  if (!a || !b) return a === b;
  return a.id === b.id
    && Math.abs(a.startedAt - b.startedAt) < 2000
    && Math.round(a.duration) === Math.round(b.duration);
}

// Discord fetches an https image link itself; anything else (a device-local
// blob, an overlong signed link) falls back to the uploaded art.
const coverImage = (url) => (url && url.startsWith('https://') && url.length <= 256 ? url : null);

// `type: 3` is "Watching", but older clients ignore it and show "Playing", so the
// verb is repeated in `details`.
export function buildActivity(scene) {
  // `type: 2` is "Listening to"; start plus end give Discord its progress bar.
  if (scene?.kind === 'music') {
    const start = scene.startedAt;
    return {
      type: 2,
      assets: {
        large_image: coverImage(scene.cover) || LARGE_IMAGE,
        large_text: clamp(scene.album || LARGE_TEXT),
        small_image: SMALL_IMAGE,
        small_text: SMALL_TEXT,
      },
      buttons: BUTTONS,
      details: clamp(scene.title),
      state: clamp(scene.artists ? `by ${scene.artists}` : 'A crimson melody'),
      timestamps: scene.duration > 0
        ? { start, end: start + Math.round(scene.duration * 1000) }
        : { start },
    };
  }

  const assets = {
    large_image: LARGE_IMAGE,
    large_text: LARGE_TEXT,
    small_image: SMALL_IMAGE,
    small_text: SMALL_TEXT,
  };
  const base = { type: 3, assets, buttons: BUTTONS };

  if (!scene || (scene.kind !== 'page' && !scene.title)) scene = pageScene('/');
  if (scene.kind === 'page') {
    return { ...base, details: scene.details, state: scene.state };
  }

  const verb = scene.kind === 'overview' ? 'Beholding' : scene.kind === 'read' ? 'Reading' : 'Watching';
  return {
    ...base,
    details: clamp(`${verb} ${scene.title}`),
    state: clamp(scene.state),
    timestamps: scene.startedAt ? { start: scene.startedAt } : undefined,
  };
}

// The client_id rides in the query string, so Discord greets with DISPATCH/READY
// on connect with no handshake. `onClose` fires once, terminally: no port
// answered or an established socket dropped.
function createRpcConnection({ onReady, onClose }) {
  let socket = null;
  let ready = false;
  let portIdx = 0;
  let closed = false;

  const tryNextPort = () => {
    if (closed) return;
    if (portIdx >= RPC_PORTS.length) {
      onClose?.();
      return;
    }
    const port = RPC_PORTS[portIdx++];
    try {
      socket = new WebSocket(
        `ws://127.0.0.1:${port}/?v=1&client_id=${DISCORD_CLIENT_ID}&encoding=json`
      );
    } catch {
      tryNextPort(); // some browsers throw synchronously on a blocked loopback
      return;
    }

    socket.onmessage = (ev) => {
      if (closed) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.cmd === 'DISPATCH' && msg.evt === 'READY') {
        ready = true;
        onReady?.();
      }
    };
    // Errors also fire close, which drives the state machine.
    socket.onerror = () => {};
    socket.onclose = () => {
      if (closed) return;
      if (ready) onClose?.();
      else tryNextPort();
    };
  };

  tryNextPort();

  return {
    send(payload) {
      if (ready && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(payload));
        return true;
      }
      return false;
    },
    close() {
      closed = true;
      try { socket?.close(); } catch { /* already gone */ }
    },
  };
}

// The desktop app talks to Discord's IPC itself, so there is no WebSocket and
// no origin check to get past. It is always "ready"; without Discord running
// the updates go nowhere, quietly.
function createNativeConnection({ onReady }) {
  const discord = window.CrimsonNative.discord;
  queueMicrotask(() => onReady?.());
  return {
    send(payload) {
      discord.setActivity(DISCORD_CLIENT_ID, payload.args.activity).catch(() => {});
      return true;
    },
    close() {},
  };
}

const setActivityFrame = (activity) => ({
  cmd: 'SET_ACTIVITY',
  nonce: nonce(),
  args: { pid: PID, activity },
});

// Mount once at the app root.
export function useDiscordPresence(pathname) {
  const [enabled, setEnabled] = useState(() => getPlaybackPrefs().discordPresence);
  const active = enabled && Boolean(pathname);
  const page = useRef(null);
  useEffect(() => {
    if (!active) return;
    page.current = pageScene(pathname);
    emit();
  }, [active, pathname]);

  useEffect(() => {
    const sync = () => setEnabled(getPlaybackPrefs().discordPresence);
    window.addEventListener('crimson-playback-prefs', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('crimson-playback-prefs', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const native = Boolean(window.CrimsonNative?.discord);
    if (!native && typeof WebSocket === 'undefined') return;

    let cancelled = false;
    let conn = null;
    let ready = false;
    let pushTimer = null;
    let retryTimer = null;
    let music = musicScene(getPlayerState());

    const push = () => {
      if (conn && ready) conn.send(setActivityFrame(buildActivity(music || media || page.current)));
    };
    const schedulePush = () => {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(push, 400);
    };

    const connect = () => {
      if (cancelled) return;
      conn = (native ? createNativeConnection : createRpcConnection)({
        onReady: () => {
          if (cancelled) return;
          ready = true;
          clearTimeout(pushTimer);
          push();
        },
        onClose: () => {
          const wasReady = ready;
          ready = false;
          conn = null;
          if (cancelled) return;
          // Only a dropped working connection retries. Re-probing when nothing
          // ever answered would spam failed-WebSocket logs for everyone without
          // a bridge.
          if (wasReady) retryTimer = setTimeout(connect, 15_000);
        },
      });
    };

    // A playing song follows the listener across pages. Starting video pauses it.
    const onPageChange = () => { if (!music) schedulePush(); };
    listeners.add(onPageChange);
    const unsubscribePlayer = subscribeToPlayer(() => {
      const next = musicScene(getPlayerState());
      if (sameMusic(music, next)) return;
      music = next;
      schedulePush();
    });
    connect();

    return () => {
      cancelled = true;
      clearTimeout(pushTimer);
      clearTimeout(retryTimer);
      listeners.delete(onPageChange);
      unsubscribePlayer();
      if (conn) {
        // Otherwise the presence lingers after logout.
        conn.send(setActivityFrame(null));
        conn.close();
      }
    };
  }, [active]);
}
