import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { getPlaybackPrefs } from '../account/playbackPrefs';
import { getState, subscribe } from '../music/player';
import CrimsonPlayer from '../watch/CrimsonPlayer';
import { buildActivity, musicScene, sameMusic, useDiscordPresence, useMediaActivity } from './discordPresence';

vi.mock('../account/playbackPrefs', () => ({ getPlaybackPrefs: vi.fn() }));
vi.mock('../music/player', async (original) => ({
  ...await original(), getState: vi.fn(), subscribe: vi.fn(),
}));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const track = { id: 4, title: 'Song', artists: ['A', 'B'], album: 'Record', duration_ms: 200_000, cover_url: 'https://cdn/c.jpg' };
const player = (patch = {}) => ({ tracks: [track], order: [0], position: 0, playing: true, currentTime: 30, duration: 200, ...patch });

describe('musicScene', () => {
  it('is null while nothing plays', () => {
    expect(musicScene(player({ playing: false }))).toBeNull();
    expect(musicScene(player({ position: -1 }))).toBeNull();
  });

  it('dates the song back to when it would have started', () => {
    const scene = musicScene(player(), 100_000);
    expect(scene.startedAt).toBe(70_000);
    expect(scene.artists).toBe('A, B');
  });
});

describe('sameMusic', () => {
  it('ignores clock drift but not a seek or a new song', () => {
    const a = musicScene(player(), 100_000);
    expect(sameMusic(a, musicScene(player({ currentTime: 30.25 }), 100_250))).toBe(true);
    expect(sameMusic(a, musicScene(player({ currentTime: 120 }), 100_250))).toBe(false);
    expect(sameMusic(a, null)).toBe(false);
    expect(sameMusic(null, null)).toBe(true);
  });
});

describe('buildActivity', () => {
  it('shows a song as listening, with a progress bar and its cover', () => {
    const activity = buildActivity(musicScene(player(), 100_000));
    expect(activity.type).toBe(2);
    expect(activity.details).toBe('Song');
    expect(activity.state).toBe('by A, B');
    expect(activity.timestamps).toEqual({ start: 70_000, end: 270_000 });
    expect(activity.assets.large_image).toBe('https://cdn/c.jpg');
  });

  it('keeps the uploaded art when the cover is not a public link', () => {
    const scene = musicScene(player({ tracks: [{ ...track, cover_url: 'blob:x' }] }), 0);
    expect(buildActivity(scene).assets.large_image).toBe('crimson');
  });

  it('still describes browsing and watching', () => {
    expect(buildActivity(null).details).toBe('Browsing the archives…');
    expect(buildActivity({ kind: 'watch', title: 'Show', state: 'Episode 2' })).toMatchObject({
      details: 'Watching Show', state: 'Episode 2', type: 3,
    });
  });

  it('links to the website and GitLab on every card', () => {
    for (const scene of [null, musicScene(player()), { kind: 'watch', title: 'XYZ', state: 'Live TV' }]) {
      expect(buildActivity(scene).buttons).toEqual([
        { label: 'Website', url: 'https://crimsonhaven.org' },
        { label: 'GitLab', url: 'https://gitlab.ramon.moe/crimsonhaven-to' },
      ]);
    }
  });
});

describe('presence updates', () => {
  let root;
  let host;
  let setActivity;
  let enabled;
  let playerState;
  let onPlayerChange;

  function Shell({ path, children }) {
    useDiscordPresence(path);
    return children;
  }

  function Reader({ chapter }) {
    useMediaActivity('read', 'The Raven', `Chapter ${chapter}`);
    return null;
  }

  async function visit(path, child = null) {
    await act(async () => root.render(createElement(Shell, { path }, child)));
    act(() => vi.advanceTimersByTime(400));
  }

  function videoEvent(name) {
    act(() => host.querySelector('video').dispatchEvent(new Event(name)));
    act(() => vi.advanceTimersByTime(400));
  }

  const activity = () => setActivity.mock.lastCall[1];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    host = document.createElement('div');
    root = createRoot(host);
    setActivity = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('CrimsonNative', { discord: { setActivity } });
    enabled = true;
    getPlaybackPrefs.mockImplementation(() => ({ discordPresence: enabled }));
    playerState = player({ playing: false });
    getState.mockImplementation(() => playerState);
    subscribe.mockImplementation((fn) => {
      onPlayerChange = fn;
      return () => { onPlayerChange = null; };
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows the channel only during playback, then restores the page', async () => {
    await visit('/live');
    expect(activity().details).toBe('Checking Live TV…');
    const channel = (name) => createElement(CrimsonPlayer, {
      key: name, title: name, src: '/stream', live: true, presenceState: 'Live TV',
    });
    await visit('/watch-live/1', channel('Moon TV'));
    expect(activity().details).toBe('Tuning in to Live TV…');
    videoEvent('play');
    expect(activity()).toMatchObject({ details: 'Watching Moon TV', state: 'Live TV', type: 3 });
    const first = activity().timestamps.start;
    await visit('/watch-live/2', channel('Sun TV'));
    videoEvent('play');
    expect(activity().details).toBe('Watching Sun TV');
    expect(activity().timestamps.start).toBeGreaterThan(first);
    videoEvent('pause');
    expect(activity().details).toBe('Tuning in to Live TV…');
    videoEvent('play');
    await visit('/messages/42');
    expect(activity().details).toBe('Checking messages');
    expect(activity().timestamps).toBeUndefined();
    expect(setActivity.mock.calls.every(([, card]) => card !== null)).toBe(true);
  });

  it('waits for a new episode to play when the video element is reused', async () => {
    const episode = (n) => createElement(CrimsonPlayer, {
      title: 'The Raven', src: '/stream', mediaKey: n, presenceState: `Season 2 · Episode ${n}`,
    });
    await visit('/watch-show/1/2/1', episode(1));
    videoEvent('play');
    expect(activity().state).toBe('Season 2 · Episode 1');
    await visit('/watch-show/1/2/2', episode(2));
    expect(activity().details).toBe('In the TV player');
    videoEvent('play');
    expect(activity().state).toBe('Season 2 · Episode 2');
  });

  it('restores the latest chapter after background music pauses', async () => {
    await visit('/read/1/2', createElement(Reader, { chapter: 2 }));
    expect(activity()).toMatchObject({ details: 'Reading The Raven', state: 'Chapter 2' });
    playerState = player();
    onPlayerChange();
    act(() => vi.advanceTimersByTime(400));
    expect(activity()).toMatchObject({ type: 2, details: 'Song' });
    await visit('/read/1/3', createElement(Reader, { chapter: 3 }));
    expect(setActivity).toHaveBeenCalledTimes(2);
    playerState = player({ playing: false });
    onPlayerChange();
    act(() => vi.advanceTimersByTime(400));
    expect(activity()).toMatchObject({ details: 'Reading The Raven', state: 'Chapter 3' });
  });

  it('sends the latest page over one browser socket and clears it on logout', async () => {
    vi.stubGlobal('CrimsonNative', undefined);
    const send = vi.fn();
    const close = vi.fn();
    const Socket = vi.fn(class {
      readyState = 1;
      send = send;
      close = close;
    });
    Socket.OPEN = 1;
    vi.stubGlobal('WebSocket', Socket);
    await visit('/calendar');
    await visit('/music/song/private-token');
    expect(send).not.toHaveBeenCalled();
    const socket = Socket.mock.instances[0];
    socket.onmessage({ data: JSON.stringify({ cmd: 'DISPATCH', evt: 'READY' }) });
    const frame = () => JSON.parse(send.mock.lastCall[0]);
    expect(frame()).toMatchObject({
      cmd: 'SET_ACTIVITY', args: { activity: { details: 'Checking out a shared song' } },
    });
    expect(send.mock.lastCall[0]).not.toContain('private-token');
    await visit('/live');
    expect(frame().args.activity.details).toBe('Checking Live TV…');
    expect(Socket).toHaveBeenCalledTimes(1);
    await visit(null);
    expect(frame().args.activity).toBeNull();
    expect(close).toHaveBeenCalledOnce();
    await visit('/movies');
    await visit(null);
    expect(close).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('clears on opt-out and sign-out, including pending updates', async () => {
    enabled = false;
    await visit('/live');
    expect(setActivity).not.toHaveBeenCalled();
    enabled = true;
    await act(async () => window.dispatchEvent(new Event('crimson-playback-prefs')));
    expect(activity().details).toBe('Checking Live TV…');
    enabled = false;
    act(() => window.dispatchEvent(new Event('crimson-playback-prefs')));
    expect(activity()).toBeNull();
    enabled = true;
    await act(async () => window.dispatchEvent(new Event('storage')));
    act(() => root.render(createElement(Shell, { path: '/movies' })));
    await visit(null);
    expect(activity()).toBeNull();
    expect(onPlayerChange).toBeNull();
  });
});
