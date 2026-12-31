import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TvFocusProvider } from './TvFocusProvider';
import { TvUpdateProvider } from './TvUpdateProvider';
import { useTvUpdate } from './TvUpdateContext';
import { DISMISSED_UPDATE_KEY, UPDATE_INITIAL_DELAY_MS, UPDATE_INTERVAL_MS } from './updater';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const RELEASE = {
  version: '0.4.27',
  files: [
    { platform: 'android', url: '/app/download/phone.apk', name: 'phone.apk', size: 1000 },
    { platform: 'androidtv', url: '/app/download/tv.apk', name: 'tv.apk', size: 2000 },
  ],
};

let root;
let host;
let origFetch;

function ManualCheck() {
  const update = useTvUpdate();
  return (
    <button type="button" data-tv-id="manual-check" onClick={() => update.checkForUpdates({ manual: true })}>
      Check now
    </button>
  );
}

async function mount(element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(element); });
  await act(async () => { await Promise.resolve(); });
}

function fakeBridge({ granted = false, initialStatus = { state: 'idle', bytes: 0, total: 0, error: null, version: null } } = {}) {
  let listener = null;
  let isGranted = granted;
  let version = '0.4.27';
  const emit = (details) => { listener?.(details); };
  const bridge = {
    install: vi.fn(async (url, nextVersion) => {
      version = nextVersion;
      if (!isGranted) return { started: false, needsPermission: true };
      emit({ state: 'downloading', bytes: 25, total: 100, error: null, version: nextVersion });
      return { started: true, version: nextVersion };
    }),
    permission: vi.fn(async () => ({ granted: isGranted })),
    cancel: vi.fn(async () => {
      emit({ state: 'cancelled', bytes: 25, total: 100, error: null, version });
      return { cancelled: true };
    }),
    status: vi.fn(async () => initialStatus),
    onProgress: vi.fn((callback) => {
      listener = callback;
      return () => { listener = null; };
    }),
  };
  return {
    bridge,
    emit,
    grant: () => { isGranted = true; },
    noListener: () => listener === null,
  };
}

function useNative(fake, appVersion = '0.4.26') {
  window.CrimsonNative = {
    platform: 'androidtv',
    appVersion,
    tv: { update: fake.bridge },
  };
}

function fetchRelease() {
  const fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith('/app/release')) {
      return { ok: true, status: 200, json: async () => RELEASE };
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  globalThis.fetch = fetchMock;
  return fetchMock;
}

beforeEach(() => {
  origFetch = globalThis.fetch;
  localStorage.clear();
});

afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  root = null;
  host?.remove();
  host = null;
  globalThis.fetch = origFetch;
  delete window.CrimsonNative;
  localStorage.clear();
  vi.useRealTimers();
});

describe('TvUpdateProvider', () => {
  it('checks 15 seconds after launch, repeats every 6 hours and opens the prompt', async () => {
    vi.useFakeTimers();
    const fake = fakeBridge();
    useNative(fake);
    const fetchMock = fetchRelease();

    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><ManualCheck /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS - 1); });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Update Ready');
    expect(dialog.textContent).toContain('Version 0.4.27');
    expect(dialog.querySelector('[data-tv-id="tv-update-install"]')?.hasAttribute('data-tv-default')).toBe(true);

    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_INTERVAL_MS); });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => { root.unmount(); });
    root = null;
    expect(fake.noListener()).toBe(true);
  });

  it('keeps a dismissed version quiet on auto check but shows it on a manual check', async () => {
    vi.useFakeTimers();
    const fake = fakeBridge();
    useNative(fake);
    fetchRelease();
    localStorage.setItem(DISMISSED_UPDATE_KEY, '0.4.27');

    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><ManualCheck /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );

    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();

    const manual = host.querySelector('[data-tv-id="manual-check"]');
    await act(async () => { manual.click(); });
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Update Ready');
  });

  it('handles install permission, progress, cancellation and failure through the bridge', async () => {
    vi.useFakeTimers();
    const fake = fakeBridge({ granted: false });
    useNative(fake);
    fetchRelease();

    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><ManualCheck /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );

    await act(async () => { host.querySelector('[data-tv-id="manual-check"]').click(); });
    await act(async () => { await Promise.resolve(); });
    await act(async () => { host.querySelector('[data-tv-id="tv-update-install"]').click(); });
    await act(async () => { await Promise.resolve(); });

    expect(fake.bridge.install).toHaveBeenCalledTimes(1);
    expect(fake.bridge.install.mock.calls[0][0]).toMatch(/\/app\/download\/tv\.apk$/);
    expect(fake.bridge.install.mock.calls[0][1]).toBe('0.4.27');
    expect(fake.bridge.permission).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Allow App Installs');

    fake.grant();
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });
    expect(fake.bridge.install).toHaveBeenCalledTimes(2);
    expect(fake.bridge.install.mock.calls[1][1]).toBe('0.4.27');
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Downloading Update');
    expect(host.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('25');
    expect(host.querySelector('[role="dialog"]').textContent).toContain('25%');

    await act(async () => { host.querySelector('[data-tv-id="tv-update-cancel"]').click(); });
    await act(async () => { await Promise.resolve(); });
    expect(fake.bridge.cancel).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Update Cancelled');

    await act(async () => { host.querySelector('[data-tv-id="tv-update-install"]').click(); });
    await act(async () => { await Promise.resolve(); });
    expect(fake.bridge.install).toHaveBeenCalledTimes(3);

    await act(async () => { fake.emit({ state: 'verifying', bytes: 100, total: 100, error: null, version: '0.4.27' }); });
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Verifying Update');

    await act(async () => { fake.emit({ state: 'failed', bytes: 100, total: 100, error: 'Disk full', version: '0.4.27' }); });
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Update Failed');
    expect(host.querySelector('[role="alert"]').textContent).toContain('Disk full');

    await act(async () => { host.querySelector('[data-tv-id="tv-update-retry"]').click(); });
    await act(async () => { await Promise.resolve(); });
    expect(fake.bridge.install).toHaveBeenCalledTimes(4);

    await act(async () => { fake.emit({ state: 'installed', bytes: 100, total: 100, error: null, version: '0.4.27' }); });
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Update Installed');
    await act(async () => { host.querySelector('[data-tv-id="tv-update-close"]').click(); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(localStorage.getItem(DISMISSED_UPDATE_KEY)).toBe('0.4.27');
  });

  it('resumes an active native download on mount and allows cancelling it', async () => {
    vi.useFakeTimers();
    const fake = fakeBridge({
      initialStatus: { state: 'downloading', bytes: 50, total: 100, error: null, version: '0.4.27' },
    });
    useNative(fake);
    const fetchMock = fetchRelease();

    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><ManualCheck /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );

    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Downloading Update');
    expect(host.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('50');
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => { host.querySelector('[data-tv-id="tv-update-cancel"]').click(); });
    await act(async () => { await Promise.resolve(); });
    expect(fake.bridge.cancel).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="dialog"]').textContent).toContain('Update Cancelled');
  });

  it('does nothing when the native updater bridge is absent', async () => {
    vi.useFakeTimers();
    window.CrimsonNative = { platform: 'androidtv', appVersion: '0.4.26', tv: {} };
    const fetchMock = fetchRelease();

    await mount(
      <MemoryRouter>
        <TvFocusProvider>
          <TvUpdateProvider><ManualCheck /></TvUpdateProvider>
        </TvFocusProvider>
      </MemoryRouter>,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_INITIAL_DELAY_MS * 2); });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
});
