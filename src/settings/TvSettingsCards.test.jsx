import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DesktopAppCard from './DesktopAppCard';
import TvStorageCard from './TvStorageCard';
import TvUpdateCard from './TvUpdateCard';
import { TvFocusProvider } from '../tv/TvFocusProvider';
import { TvUpdateProvider } from '../tv/TvUpdateProvider';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let estimateResult = { usage: 64 * 1024 * 1024, quota: 1024 * 1024 * 1024 };
const estimateMock = vi.fn(async () => estimateResult);
let videoState = { entries: {}, progress: {}, waiting: null, prefs: {} };
let musicState = { saved: {}, stored: new Set(), progress: null, failed: 0 };
const forgetVideoMock = vi.fn(async () => {
  videoState = { ...videoState, entries: {} };
  estimateResult = { usage: 14 * 1024 * 1024, quota: 1024 * 1024 * 1024 };
});
const forgetMusicMock = vi.fn(async () => {
  musicState = { ...musicState, saved: {}, stored: new Set() };
  estimateResult = { usage: 2 * 1024 * 1024, quota: 1024 * 1024 * 1024 };
});
let publicConfig = { desktop_app: true };
const apiFetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({ version: '1.0.0', files: [{ name: 'app.dmg', platform: 'macos', url: '/app/download/app.dmg', size: 1000 }] }),
}));

vi.mock('../deviceCache', () => ({ estimate: (...args) => estimateMock(...args) }));
vi.mock('../offline/store', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useVideoDownloads: () => videoState };
});
vi.mock('../offline/queue', () => ({ forgetVideoDownloads: (...args) => forgetVideoMock(...args) }));
vi.mock('../music/downloads', () => ({
  useDownloads: () => musicState,
  forgetDownloads: (...args) => forgetMusicMock(...args),
}));
vi.mock('../api/client', () => ({
  usePublicConfig: () => publicConfig,
  apiFetch: (...args) => apiFetchMock(...args),
}));

let root;
let host;

async function mount(element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(element); });
  await act(async () => { await Promise.resolve(); });
}

beforeEach(() => {
  localStorage.clear();
  estimateResult = { usage: 64 * 1024 * 1024, quota: 1024 * 1024 * 1024 };
  videoState = {
    entries: {
      ep1: { id: 'ep1', titleKey: 'anime:1', titleName: 'Anime 01', status: 'done', bytes: 50 * 1024 * 1024, addedAt: 1 },
    },
    progress: {},
    waiting: null,
    prefs: {},
  };
  musicState = {
    saved: { 1: { playlist: { id: 1, name: 'Night' }, tracks: [{ id: 10 }] } },
    stored: new Set([10]),
    progress: null,
    failed: 0,
  };
  publicConfig = { desktop_app: true };
  estimateMock.mockClear();
  forgetVideoMock.mockClear();
  forgetMusicMock.mockClear();
  apiFetchMock.mockClear();
});

afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  root = null;
  host?.remove();
  host = null;
  delete window.CrimsonNative;
  localStorage.clear();
});

describe('TV settings cards', () => {
  it('shows installed version in TvUpdateCard on TV even without the updater bridge', async () => {
    window.CrimsonNative = { platform: 'androidtv', appVersion: '0.4.26', tv: {} };
    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><TvUpdateCard /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );
    expect(host.textContent).toContain('Android TV App');
    expect(host.textContent).toContain('0.4.26');
    expect(host.querySelector('[data-tv-id="tv-update-check"]')).toBeNull();
  });

  it('hides DesktopAppCard in TV mode', async () => {
    localStorage.setItem('crimson:tv', '1');
    await mount(
      <MemoryRouter>
        <TvFocusProvider><DesktopAppCard /></TvFocusProvider>
      </MemoryRouter>,
    );
    expect(host.textContent).toBe('');
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('shows storage usage and clears downloads only after confirmation in TvStorageCard', async () => {
    localStorage.setItem('crimson:tv', '1');
    await mount(
      <MemoryRouter>
        <TvFocusProvider><TvStorageCard /></TvFocusProvider>
      </MemoryRouter>,
    );
    expect(host.querySelector('[data-testid="tv-storage-used"]').textContent).toContain('64.0 MB');
    expect(host.querySelector('[data-testid="tv-storage-videos"]').textContent).toContain('1 item (50.0 MB)');
    expect(host.querySelector('[data-testid="tv-storage-music"]').textContent).toContain('1 playlist, 1 song');

    const clearVideos = host.querySelector('[data-tv-id="tv-storage-clear-videos"]');
    await act(async () => { clearVideos.click(); });
    expect(forgetVideoMock).not.toHaveBeenCalled();
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Clear Video Downloads?');
    expect(host.querySelector('[data-tv-id="confirm-cancel"]').hasAttribute('data-tv-default')).toBe(true);

    await act(async () => { host.querySelector('[data-tv-id="confirm-cancel"]').click(); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(forgetVideoMock).not.toHaveBeenCalled();

    const beforeCalls = estimateMock.mock.calls.length;
    await act(async () => { clearVideos.click(); });
    await act(async () => { host.querySelector('[data-tv-id="confirm-accept"]').click(); });
    await act(async () => { await Promise.resolve(); });
    expect(forgetVideoMock).toHaveBeenCalledTimes(1);
    expect(estimateMock.mock.calls.length).toBeGreaterThan(beforeCalls);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('hides TvStorageCard outside TV mode', async () => {
    await mount(
      <MemoryRouter>
        <TvFocusProvider><TvStorageCard /></TvFocusProvider>
      </MemoryRouter>,
    );
    expect(host.textContent).toBe('');
  });
});
