import { expect, test } from '@playwright/test';

import { active, boot } from './support/tv';

const RELEASE = {
  version: '0.4.27',
  files: [{ platform: 'androidtv', url: '/app/download/tv.apk', name: 'tv.apk', size: 4_096 }],
};

async function fakeNativeUpdater(page) {
  await page.addInitScript(() => {
    window.CrimsonNative = {
      platform: 'androidtv',
      contractVersion: 2,
      appVersion: '0.4.26',
      apiBaseUrl: 'http://127.0.0.1:5199',
      backends: { manage: () => {} },
      tv: {
        exit: async () => {},
        update: {
          install: async (url, version) => ({ started: true, version }),
          permission: async () => ({ granted: true }),
          cancel: async () => ({ cancelled: true }),
          status: async () => ({ state: 'idle', bytes: 0, total: 0, error: null, version: null }),
          onProgress: () => () => {},
        },
      },
    };
  });
}

test('offers an update on its own after launch and Later hides that version', async ({ page }) => {
  await page.clock.install();
  await page.route('**/app/release', (route) => route.fulfill({ json: RELEASE }));
  await fakeNativeUpdater(page);
  await boot(page);

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.clock.runFor(16_000);

  await expect(page.getByRole('dialog')).toContainText('Update Ready');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-install');

  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-update-later');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('crimson:tv-update-dismissed'))).toBe('0.4.27');
});
