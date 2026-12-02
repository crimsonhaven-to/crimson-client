import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./trackStore', () => ({ localAudio: async () => null }));
vi.mock('./preload', () => ({ preloadAhead: () => {}, preloadCount: () => 0 }));
vi.mock('./listens', () => ({ beginListen: vi.fn(), endListen: vi.fn(), flushListens: vi.fn(), heardUntil: vi.fn() }));

class FakeAudio extends EventTarget {
  constructor() {
    super();
    this.src = '';
    this.currentTime = 0;
    this.duration = NaN;
    this.paused = true;
    this.volume = 1;
    this.playbackRate = 1;
  }

  play() {
    this.paused = false;
    this.fire('play');
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
    this.fire('pause');
  }

  load() {}

  removeAttribute(name) {
    if (name === 'src') this.src = '';
  }

  fire(type) {
    this.dispatchEvent(new Event(type));
  }
}

const decks = [];
vi.stubGlobal('Audio', class extends FakeAudio {
  constructor() {
    super();
    decks.push(this);
  }
});

const player = await import('./player');
const { setCrossfadeSetting } = await import('./crossfade');
const { formatSleepCompact, formatSleepStatus } = await import('./sleepTimer');

const track = (id) => ({ id, title: `Song ${id}`, artists: [], duration_ms: 100_000, stream_url: `https://cdn/${id}.m4a` });

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

async function startTwoSongs() {
  player.playTracks([track(1), track(2)], 0, null, { shuffle: false });
  await flushMicrotasks();
  const first = decks.find((d) => d.src.endsWith('/1.m4a'));
  first.duration = 100;
  first.fire('playing');
  return first;
}

async function reachTheEnd(deck) {
  deck.currentTime = 96;
  deck.fire('timeupdate');
  await flushMicrotasks();
  return decks.find((d) => d.src.endsWith('/2.m4a'));
}

describe('sleep timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T22:00:00.000Z'));
    player.close();
    setCrossfadeSetting({ on: false, seconds: 5 });
    localStorage.clear();
  });

  afterEach(() => {
    player.close();
    vi.useRealTimers();
  });

  it('pauses playback on expiry, keeps queue and position intact, and clears the timer', async () => {
    const first = await startTwoSongs();
    first.currentTime = 42;

    player.setSleepTimer(15);
    expect(player.getState().sleepTimer).toEqual({
      endsAt: Date.now() + 15 * 60_000,
      endOfTrack: false,
      minutes: 15,
    });

    vi.advanceTimersByTime(15 * 60_000 - 1);
    expect(player.getState().playing).toBe(true);
    expect(player.getState().sleepTimer).not.toBeNull();

    vi.advanceTimersByTime(1);
    expect(first.paused).toBe(true);
    expect(player.getState().playing).toBe(false);
    expect(player.getState().sleepTimer).toBeNull();
    expect(player.getState().position).toBe(0);
    expect(player.getState().tracks).toHaveLength(2);
    expect(first.currentTime).toBe(42);

    // Resuming with one tap works without reloading the queue.
    player.play();
    expect(first.paused).toBe(false);
    expect(player.getState().playing).toBe(true);
  });

  it('does not emit per-second store updates and does not persist to localStorage', async () => {
    await startTwoSongs();
    player.setSleepTimer(30);

    const listener = vi.fn();
    const unsubscribe = player.subscribe(listener);
    vi.advanceTimersByTime(60_000);
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();

    player.pause();
    const saved = JSON.parse(localStorage.getItem('crimson:music-queue') || '{}');
    expect(saved.sleepTimer).toBeUndefined();
  });

  it('cancels cleanly when turned off', async () => {
    const first = await startTwoSongs();
    player.setSleepTimer(15);
    player.clearSleepTimer();
    expect(player.getState().sleepTimer).toBeNull();

    vi.advanceTimersByTime(20 * 60_000);
    expect(first.paused).toBe(false);
    expect(player.getState().playing).toBe(true);
  });

  it('replaces a previous timer rather than stacking', async () => {
    const first = await startTwoSongs();
    player.setSleepTimer(30);
    player.setSleepTimer(15);
    expect(player.getState().sleepTimer.minutes).toBe(15);

    vi.advanceTimersByTime(15 * 60_000);
    expect(first.paused).toBe(true);
    expect(player.getState().sleepTimer).toBeNull();

    // Resuming after the 15-minute timer must not be interrupted at 30 minutes.
    player.play();
    expect(first.paused).toBe(false);
    vi.advanceTimersByTime(20 * 60_000);
    expect(first.paused).toBe(false);
    expect(player.getState().playing).toBe(true);
  });

  it('pauses at the end of the current track instead of advancing and clears itself', async () => {
    const first = await startTwoSongs();
    player.setSleepTimerEndOfTrack();
    expect(player.getState().sleepTimer).toEqual({
      endsAt: null,
      endOfTrack: true,
      minutes: null,
    });

    first.fire('ended');
    await flushMicrotasks();

    expect(first.paused).toBe(true);
    expect(player.getState().playing).toBe(false);
    expect(player.getState().position).toBe(0);
    expect(player.getState().sleepTimer).toBeNull();
  });

  it('prevents crossfade from pre-starting the next track in end-of-track mode', async () => {
    setCrossfadeSetting({ on: true, seconds: 5 });
    const first = await startTwoSongs();
    player.setSleepTimerEndOfTrack();

    const second = await reachTheEnd(first);
    expect(second).toBeUndefined();
    expect(player.getState().position).toBe(0);
    expect(first.paused).toBe(false);

    first.fire('ended');
    await flushMicrotasks();
    expect(first.paused).toBe(true);
    expect(player.getState().position).toBe(0);
    expect(player.getState().sleepTimer).toBeNull();
  });

  it('disarms an already preloaded next track when switching to end-of-track mode', async () => {
    setCrossfadeSetting({ on: true, seconds: 5 });
    const first = await startTwoSongs();

    // Advance into the arming window before turning on end-of-track.
    first.currentTime = 80;
    first.fire('timeupdate');
    await flushMicrotasks();
    const armedDeck = decks.find((d) => d.src.endsWith('/2.m4a'));
    expect(armedDeck).toBeDefined();

    player.setSleepTimerEndOfTrack();
    expect(armedDeck.src).toBe('');

    const second = await reachTheEnd(first);
    expect(second).toBeUndefined();
    expect(player.getState().position).toBe(0);
  });

  it('cancels a crossfade in progress cleanly on expiry and keeps playback stopped', async () => {
    setCrossfadeSetting({ on: true, seconds: 5 });
    const first = await startTwoSongs();

    player.setSleepTimer(15);
    vi.advanceTimersByTime(15 * 60_000 - 1_000);

    const second = await reachTheEnd(first);
    expect(second).toBeDefined();
    expect(player.getState().position).toBe(1);

    second.currentTime = 1.5;
    second.fire('timeupdate');
    expect(second.volume).toBeGreaterThan(0);
    expect(second.volume).toBeLessThan(1);
    expect(first.paused).toBe(false);

    // Timer expires mid-fade.
    vi.advanceTimersByTime(1_000);

    expect(player.getState().sleepTimer).toBeNull();
    expect(player.getState().playing).toBe(false);
    expect(first.paused).toBe(true);
    expect(first.src).toBe('');
    expect(first.volume).toBe(1);
    expect(second.paused).toBe(true);
    expect(second.volume).toBe(1);

    // Further timer ticks must not restart anything or touch volumes.
    vi.advanceTimersByTime(10_000);
    expect(first.paused).toBe(true);
    expect(second.paused).toBe(true);
    expect(second.volume).toBe(1);
    expect(player.getState().playing).toBe(false);
  });

  it('clears the timer on close() so it never fires afterward', async () => {
    await startTwoSongs();
    player.setSleepTimer(15);
    expect(player.getState().sleepTimer).not.toBeNull();

    player.close();
    expect(player.getState().sleepTimer).toBeNull();

    // Starting a new queue later must not be paused by the cleared timer.
    const nextDeck = await startTwoSongs();
    vi.advanceTimersByTime(15 * 60_000);
    expect(nextDeck.paused).toBe(false);
    expect(player.getState().playing).toBe(true);
  });

  it('is harmless to arm and let expire while nothing is playing', () => {
    expect(player.getState().position).toBe(-1);
    player.setSleepTimer(15);
    expect(player.getState().sleepTimer.minutes).toBe(15);

    vi.advanceTimersByTime(15 * 60_000);
    expect(player.getState().sleepTimer).toBeNull();
    expect(player.getState().playing).toBe(false);
  });

  it('formats remaining countdown and end-of-track labels', () => {
    const minuteTimer = { endsAt: 1000, endOfTrack: false, minutes: 30 };
    const trackTimer = { endsAt: null, endOfTrack: true, minutes: null };

    expect(formatSleepStatus(minuteTimer, 24 * 60 + 31)).toBe('24:31');
    expect(formatSleepStatus(trackTimer, null)).toBe('after this track');
    expect(formatSleepStatus(null, null)).toBeNull();

    expect(formatSleepCompact(minuteTimer, 24 * 60 + 31)).toBe('25m');
    expect(formatSleepCompact(minuteTimer, 45)).toBe('45s');
    expect(formatSleepCompact(trackTimer, null)).toBeNull();
  });
});
