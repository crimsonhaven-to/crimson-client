import { expect, test } from '@playwright/test';

import { active, boot, pressUntil } from './support/tv';

const RELEASE = {
  version: '0.4.27',
  files: [
    { platform: 'android', url: '/app/download/phone.apk', name: 'phone.apk', size: 2_000_000 },
    { platform: 'androidtv', url: '/app/download/tv.apk', name: 'tv.apk', size: 4_096 },
  ],
};

async function serveRelease(page) {
  await page.route('**/app/release', (route) => route.fulfill({ json: RELEASE }));
}

async function fakeNativeUpdater(page, { granted = false } = {}) {
  await page.addInitScript(({ initialGranted }) => {
    const listeners = new Set();
    const state = {
      granted: initialGranted,
      installs: [],
      permissionCalls: 0,
      cancelCalls: 0,
      emit(details) {
        for (const callback of listeners) callback(details);
      },
    };
    window.__tvUpdates = state;
    window.CrimsonNative = {
      platform: 'androidtv',
      contractVersion: 2,
      appVersion: '0.4.26',
      apiBaseUrl: 'http://127.0.0.1:5199',
      backends: { manage: () => {} },
      tv: {
        exit: async () => {},
        update: {
          install: async (url, version) => {
            state.installs.push({ url, version });
            if (!state.granted) return { started: false, needsPermission: true };
            state.emit({ state: 'downloading', bytes: 1024, total: 4096, error: null, version });
            return { started: true, version };
          },
          permission: async () => {
            state.permissionCalls += 1;
            return { granted: state.granted };
          },
          cancel: async () => {
            state.cancelCalls += 1;
            state.emit({ state: 'cancelled', bytes: 1024, total: 4096, error: null, version: '0.4.27' });
            return { cancelled: true };
          },
          status: async () => ({ state: 'idle', bytes: 0, total: 0, error: null, version: null }),
          onProgress: (callback) => {
            listeners.add(callback);
            return () => listeners.delete(callback);
          },
        },
      },
    };
  }, { initialGranted: granted });
}

test('checks for updates with the remote, handles permission, cancellation and installs', async ({ page }) => {
  await serveRelease(page);
  await fakeNativeUpdater(page, { granted: false });
  await boot(page, { path: '/settings' });

  await expect(page.getByText('Android TV App')).toBeVisible();
  await pressUntil(page, 'ArrowDown', (current) => current?.id === 'tv-update-check', 80);
  await page.keyboard.press('Enter');

  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-install');
  await expect(page.getByRole('dialog')).toContainText('Update Ready');
  await expect(page.getByRole('dialog')).toContainText('Version 0.4.27');

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-open-settings');
  await expect(page.getByRole('dialog')).toContainText('Allow App Installs');
  expect(await page.evaluate(() => ({
    installs: window.__tvUpdates.installs.length,
    permissionCalls: window.__tvUpdates.permissionCalls,
  }))).toEqual({ installs: 1, permissionCalls: 1 });

  await page.evaluate(() => {
    window.__tvUpdates.granted = true;
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByRole('dialog')).toContainText('Downloading Update');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-cancel');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
  expect(await page.evaluate(() => window.__tvUpdates.installs.length)).toBe(2);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Update Cancelled');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-install');
  expect(await page.evaluate(() => window.__tvUpdates.cancelCalls)).toBe(1);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Downloading Update');
  expect(await page.evaluate(() => window.__tvUpdates.installs.length)).toBe(3);

  await page.evaluate(() => {
    window.__tvUpdates.emit({ state: 'installed', bytes: 4096, total: 4096, error: null, version: '0.4.27' });
  });
  await expect(page.getByRole('dialog')).toContainText('Update Installed');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-close');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-check');
  expect(await page.evaluate(() => localStorage.getItem('crimson:tv-update-dismissed'))).toBe('0.4.27');
  await expect(page.getByText('Version 0.4.27 is installed')).toBeVisible();
});
