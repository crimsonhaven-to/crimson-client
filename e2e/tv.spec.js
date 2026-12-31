import { expect, test } from '@playwright/test';

import { delayStub, resetStub, setChat, setContinueWatching, setE2ee } from './support/stub';
import { active, boot, pressUntil, repeatKey } from './support/tv';

const SEARCH = { label: 'Search all titles' };

const waitForCards = async (page) => {
  await expect(page.locator('[data-tv-id^="anime-60"]').first()).toBeVisible();
  await expect(page.locator('[data-tv-id^="anime-50"]').first()).toBeVisible();
};

test.beforeEach(async () => {
  await resetStub();
});

test('holds arrows in bounds, crosses rows and restores the remembered column', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await waitForCards(page);

  await page.keyboard.press('ArrowDown');
  const first = await active(page);
  expect(first.id).toMatch(/^anime-60\d\d$/);
  expect(first).toMatchObject({ row: 'cards', inRow: true, onScreen: true });

  await repeatKey(page, 'ArrowRight', 30);
  expect(await active(page)).toMatchObject({ id: 'anime-6012', row: 'cards', inRow: true, onScreen: true });
  await page.keyboard.press('ArrowRight');
  expect((await active(page)).id).toBe('anime-6012');

  await repeatKey(page, 'ArrowLeft', 30);
  expect(await active(page)).toMatchObject({ id: 'anime-6001', row: 'cards', inRow: true, onScreen: true });
  await page.keyboard.press('ArrowLeft');
  expect((await active(page)).id).toBe('anime-6001');

  const visited = [];
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('ArrowDown');
    const current = await active(page);
    expect(current).toMatchObject({ row: 'cards', inRow: true, onScreen: true });
    visited.push(current.id);
  }
  expect(visited.map(id => id.split('-')[0])).toEqual(['anime', 'show', 'movie', 'manga']);
  expect(new Set(visited).size).toBe(4);

  for (const id of [...visited].reverse().slice(1)) {
    await page.keyboard.press('ArrowUp');
    expect(await active(page)).toMatchObject({ id, row: 'cards', inRow: true, onScreen: true });
  }
  await page.keyboard.press('ArrowUp');
  expect(await active(page)).toMatchObject({ id: 'anime-6001', row: 'cards' });

  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await page.keyboard.press('ArrowUp');
  expect((await active(page)).row).toBe('nav');
});

test('delayed content never steals focus after the user moved', async ({ page }) => {
  await delayStub({ '/recommendations': 1500, '/trending': 1500, '/trending/shows': 1500, '/trending/movies': 1500, '/trending/manga': 1500 });
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);

  await page.keyboard.press('ArrowUp');
  const parked = await active(page);
  expect(parked.row).toBe('nav');

  await expect(page.locator('[data-tv-id="anime-6001"]')).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(300);
  expect(await active(page)).toEqual(parked);
});

test('closes a layer on Escape and restores its opener', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);

  await page.keyboard.press('ArrowUp');
  await pressUntil(page, 'ArrowRight', (current) => current.label === 'Account menu');
  await page.keyboard.press('Enter');

  await expect.poll(async () => (await active(page))?.text).toContain('Profile');
  const insideMenu = async () => page.evaluate(() => !!document.activeElement?.closest('.cp-rise'));
  expect(await insideMenu()).toBe(true);

  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp']) {
    await page.keyboard.press(key);
    expect(await insideMenu()).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.label).toBe('Account menu');
  expect(await page.locator('.cp-rise').count()).toBe(0);

  await page.keyboard.press('Escape');
  expect(new URL(page.url()).pathname).toBe('/');
  expect((await active(page))?.label).toBe('Account menu');
});

test('returns home on Back from a pushed route and restores the card', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await waitForCards(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const card = await active(page);
  expect(card.id).toMatch(/^anime-60\d\d$/);
  const anilistId = Number(card.id.split('-')[1]) - 3000;

  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/anime/${anilistId}`);

  await page.keyboard.press('Escape');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect.poll(async () => (await active(page))?.id).toBe(card.id);
});

test('reload with tv=0 brings back the ordinary layout without spatial focus', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-tv'))).toBe(true);

  await page.goto('/?tv=0');
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-tv'))).toBe(false);
  await expect(page.locator('footer')).toBeVisible();

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  expect(await active(page)).toBeNull();
});

test('removes a card and recovers focus next to its old spot', async ({ page }) => {
  await boot(page, { path: '/recently-watched' });
  await expect(page.getByLabel('Remove from history')).toHaveCount(3);
  await expect.poll(async () => (await active(page))?.id).toBe('history-search');

  await page.keyboard.press('ArrowDown');
  if ((await active(page))?.label !== 'Remove from history') {
    await pressUntil(page, 'ArrowRight', (current) => current?.label === 'Remove from history', 8);
  }

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.text).toBe('Cancel');
  await page.keyboard.press('ArrowRight');
  expect((await active(page))?.text).toBe('Remove');
  await page.keyboard.press('Enter');

  await expect(page.getByLabel('Remove from history')).toHaveCount(2);
  const after = await active(page);
  expect(after?.tag).toBe('BUTTON');
  expect(after?.row).toBe('history');
  expect(after?.inRow).toBe(true);
  expect(after?.onScreen).toBe(true);
});

test('signs in by keyboard from a fresh start and dismisses the tour on Escape', async ({ page }) => {
  await boot(page, { session: false });
  await expect(page.locator('svg[role="img"]')).toBeVisible();
  await expect.poll(async () => (await active(page))?.id).toBe('pair-email-fallback');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.label).toBe('Email address');

  await page.keyboard.type('raymond@example.com');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.label).toBe('Password');
  await page.keyboard.type('correct horse battery');
  await page.keyboard.press('ArrowDown');

  const submit = await active(page);
  expect(submit.tag).toBe('BUTTON');
  expect(submit.text).toContain('Sign In');
  await page.keyboard.press('Enter');

  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
});

test('pairs a TV through /pair after a signed-out phone logs in', async ({ page, browser }) => {
  await boot(page, { session: false });
  await expect(page.locator('svg[role="img"]')).toBeVisible();
  const codeBox = page.locator('[aria-label^="Pairing code "]');
  await expect(codeBox).toBeVisible();
  const code = (await codeBox.textContent()).trim();
  expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await phoneContext.newPage();
  try {
    await phone.goto(`/pair?code=${encodeURIComponent(code)}`);
    await expect(phone.getByLabel('Email address')).toBeVisible();
    await phone.getByLabel('Email address').fill('raymond@example.com');
    await phone.getByLabel('Password', { exact: true }).fill('correct horse battery');
    await phone.locator('form').getByRole('button', { name: 'Sign In' }).click();

    await expect.poll(() => new URL(phone.url()).pathname).toBe('/pair');
    await expect(phone.locator('#pair-code')).toHaveValue(code);
    await phone.getByRole('button', { name: 'Pair TV' }).click();
    await expect(phone.getByText('TV paired')).toBeVisible();
  } finally {
    await phoneContext.close();
  }

  await expect.poll(() => new URL(page.url()).pathname, { timeout: 10_000 }).toBe('/');
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => (await active(page))?.label, { timeout: 10_000 }).toBe(SEARCH.label);
});

test('edits a query in the middle, chooses a suggestion and reaches Play', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await waitForCards(page);

  await page.keyboard.type('anme');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('i');
  await expect.poll(() => page.getByRole('combobox').inputValue()).toBe('anime');

  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const chosen = page.getByRole('option', { selected: true });
  await expect(chosen).toContainText('Anime 04');
  await page.keyboard.press('Enter');

  await expect.poll(() => new URL(page.url()).pathname).toBe('/anime/1004');
  await expect.poll(async () => (await active(page))?.id).toBe('play');
  expect((await active(page)).text).toContain('Start Watching');

  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/watch/1004/1/1');
});

test('Back from an overview returns to the scrolled row and its card', async ({ page }) => {
  await boot(page);
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await waitForCards(page);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const card = await active(page);
  expect(card.id).toMatch(/^anime-50\d\d$/);
  expect(card).toMatchObject({ row: 'cards', inRow: true, onScreen: true });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).pathname).toMatch(/^\/anime\/\d+$/);
  await page.keyboard.press('Escape');

  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect.poll(async () => (await active(page))?.id).toBe(card.id);
  expect(await active(page)).toMatchObject({ row: 'cards', inRow: true, onScreen: true });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('toggles a setting from the remote and keeps focus on the switch', async ({ page }) => {
  await boot(page, { path: '/settings' });
  const toggle = page.getByRole('switch', { name: 'Toggle Lite Background' });
  await expect(toggle).toBeVisible();

  await pressUntil(page, 'ArrowDown', (current) => current?.text?.startsWith('Crimson'), 16);
  await page.keyboard.press('ArrowRight');
  await pressUntil(page, 'ArrowDown', (current) => current?.label === 'Toggle Lite Background', 4);
  const before = await toggle.getAttribute('aria-checked');
  await page.keyboard.press('Enter');
  await expect(toggle).not.toHaveAttribute('aria-checked', before);

  const after = await active(page);
  expect(after?.label).toBe('Toggle Lite Background');
  expect(after?.tag).toBe('BUTTON');
  expect(after?.onScreen).toBe(true);
});

test('creates a watchlist and cancels deleting it without losing focus', async ({ page }) => {
  await boot(page, { path: '/watchlists' });
  await expect.poll(async () => (await active(page))?.id).toBe('watchlist-search');

  await page.keyboard.press('ArrowUp');
  await pressUntil(page, 'ArrowRight', (current) => current?.id === 'watchlist-new', 12);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('watchlist-new-name');
  await page.keyboard.type('Anime Night');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('watchlist-import');
  await pressUntil(page, 'ArrowDown', (current) => current?.id === 'watchlist-delete', 6);

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.text).toBe('Cancel');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.id).toBe('watchlist-delete');
  expect(await page.getByRole('dialog').count()).toBe(0);
});

test('puts Continue Watching first on TV home and hides it in plain browser mode', async ({ page }, testInfo) => {
  const token = `cw-${testInfo.project.name}-${Date.now()}`;
  const seeded = [
    {
      item_key: 'anime:1004:1:2',
      anilist_id: 1004,
      tmdb_id: 5004,
      media_type: 'anime',
      season_number: 1,
      episode_number: 2,
      title: 'Anime 04',
      poster: '',
      position_seconds: 420,
      duration_seconds: 1440,
    },
    {
      item_key: 'movie:8001',
      tmdb_id: 8001,
      media_type: 'movie',
      title: 'Movie 01',
      poster: '',
      position_seconds: 1200,
      duration_seconds: 5400,
    },
    {
      item_key: 'manga:9001:1',
      anilist_id: 9001,
      media_type: 'manga',
      episode_number: 12,
      title: 'Manga 01',
      poster: '',
      position_seconds: 300,
      duration_seconds: 600,
    },
  ];
  await setContinueWatching(seeded, token);
  try {
    await boot(page, { session: token });
    await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
    await expect(page.locator('[data-tv-id="continue-anime:1004:1:2"]')).toBeVisible();
    await expect(page.locator('[data-tv-id="continue-manga:9001:1"]')).toHaveCount(0);
    await waitForCards(page);

    const headings = await page.locator('section h2').allTextContents();
    expect(headings[0]).toContain('Continue Watching');
    expect(headings[1]).toContain('Recommended');

    await page.keyboard.press('ArrowDown');
    const landed = await active(page);
    expect(landed.id).toMatch(/^continue-/);
    expect(landed).toMatchObject({ row: 'cards', inRow: true, onScreen: true });
    if (landed.id !== 'continue-anime:1004:1:2') {
      await page.keyboard.press('ArrowLeft');
    }
    expect(await active(page)).toMatchObject({
      id: 'continue-anime:1004:1:2',
      row: 'cards',
      inRow: true,
      onScreen: true,
    });

    await page.keyboard.press('Enter');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/watch/1004/1/2');

    await page.goto('/?tv=0');
    await expect(page.locator('footer')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Continue Watching/i })).toHaveCount(0);
  } finally {
    await setContinueWatching(null, token);
  }
});

test('shows version, backend and storage in TV settings and confirms before clearing downloads', async ({ page }) => {
  await page.route('**/config', (route) => route.fulfill({
    json: { demo_mode: false, music_enabled: false, desktop_app: true },
  }));
  await page.route('**/app/release', (route) => route.fulfill({
    json: {
      version: '0.5.0',
      files: [{ platform: 'linux', kind: 'appimage', name: 'app.AppImage', url: '/app/download/app.AppImage', size: 1024 }],
    },
  }));
  await page.addInitScript(() => {
    window.CrimsonNative = {
      platform: 'androidtv',
      contractVersion: 2,
      appVersion: '0.4.26',
      apiBaseUrl: 'http://127.0.0.1:5199',
      backends: { manage: () => {} },
      tv: { exit: async () => {} },
    };
    localStorage.setItem('crimson:video-downloads', JSON.stringify({
      'anime:1001:1:1': {
        id: 'anime:1001:1:1',
        titleKey: 'anime:1001',
        titleName: 'Anime 01',
        href: '/anime/1001',
        kind: 'episode',
        season: 1,
        episode: 1,
        status: 'done',
        bytes: 50 * 1024 * 1024,
        addedAt: 1,
      },
    }));
    localStorage.setItem('crimson:music-downloads', JSON.stringify({
      '42': {
        playlist: { id: 42, name: 'Night Drive' },
        tracks: [{ id: 1, title: 'Track 1', status: 'ready', stream_url: '/song/1' }],
      },
    }));
  });

  await boot(page, { path: '/settings' });
  await expect(page.getByText('Android TV App')).toBeVisible();
  await expect(page.getByText('Installed version 0.4.26')).toBeVisible();
  await expect(page.getByText('Your Haven')).toBeVisible();
  await expect(page.getByText('The App', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('tv-storage-videos')).toContainText('1 item (50.0 MB)');
  await expect(page.getByTestId('tv-storage-music')).toContainText('1 playlist');

  await pressUntil(page, 'ArrowDown', (current) => current?.id === 'tv-storage-clear-videos', 30);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toContainText('Clear Video Downloads?');
  await expect.poll(async () => (await active(page))?.id).toBe('confirm-cancel');
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(async () => (await active(page))?.id).toBe('tv-storage-clear-videos');
  await expect(page.getByTestId('tv-storage-videos')).toContainText('1 item (50.0 MB)');

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('confirm-cancel');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await active(page))?.id).toBe('confirm-accept');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('tv-storage-videos')).toContainText('None saved');
  expect(await page.evaluate(() => localStorage.getItem('crimson:video-downloads'))).toBe('{}');
  await expect.poll(async () => (await active(page))?.id).toBe('tv-storage-clear-music');

  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('confirm-cancel');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('tv-storage-music')).toContainText('None saved');
  expect(await page.evaluate(() => localStorage.getItem('crimson:music-downloads'))).toBe('{}');
  const settled = await active(page);
  expect(settled).not.toBeNull();
  expect(settled.onScreen).toBe(true);
});

async function signInByEmailOnTv(page) {
  await boot(page, { session: false });
  await expect(page.locator('svg[role="img"]')).toBeVisible();
  await expect.poll(async () => (await active(page))?.id).toBe('pair-email-fallback');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.label).toBe('Email address');
  await page.keyboard.type('raymond@example.com');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.label).toBe('Password');
  await page.keyboard.type('correct horse battery');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
}

test('runs the TV welcome tour with arrows, Enter on Next, CTA navigation and Escape close', async ({ page }) => {
  await signInByEmailOnTv(page);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Welcome to the Haven');
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');

  // Arrows stay inside the tour layer without stepping slides directly.
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await active(page))?.id).toBe('tour-prev');
  await expect(dialog).toContainText('Welcome to the Haven');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');

  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('Built for Your Remote');
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');

  // Escape closes only the tour and leaves focus usable on the home page.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);
  await waitForCards(page);
  await page.keyboard.press('ArrowDown');
  expect((await active(page))?.row).toBe('cards');

  // Sign out and sign back in to exercise the CTA path.
  await page.evaluate(() => localStorage.removeItem('crimson_session'));
  await signInByEmailOnTv(page);
  await expect(dialog).toBeVisible();
  await expect.poll(async () => (await active(page))?.id).toBe('tour-next');

  // Advance to "Streams That Bend to Your Will" which offers "Open Preferences".
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Enter');
  }
  await expect(dialog).toContainText('Streams That Bend to Your Will');
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.id).toBe('tour-cta');
  await page.keyboard.press('Enter');

  await expect(dialog).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe('/settings');
  await expect(page.getByRole('heading', { name: /Your Preferences/i })).toBeVisible();
});

test('reaches Lumi chat from TV home, sends a prompt and keeps composer focus', async ({ page }, testInfo) => {
  const token = `lumi-${testInfo.project.name}-${Date.now()}`;
  await setChat(token, { available: true, greetings: ['What shall we watch tonight?'] });
  try {
    await boot(page, { session: token });
    await expect(page.locator('[data-tv-id="home-lumi"]')).toBeVisible();
    await expect.poll(async () => (await active(page))?.label).toBe(SEARCH.label);

    await pressUntil(page, 'ArrowDown', (current) => current?.id === 'home-lumi', 6);
    await page.keyboard.press('Enter');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/chat');

    await expect.poll(async () => (await active(page))?.id).toBe('lumi-input');
    expect((await active(page))?.onScreen).toBe(true);

    await page.keyboard.type('Recommend an anime');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Recommend an anime', { exact: true })).toBeVisible();
    await expect(page.getByText('Lumi heard: Recommend an anime', { exact: true })).toBeVisible();
    await expect(page.locator('[data-tv-id="lumi-input"]')).toHaveValue('');
    await expect.poll(async () => (await active(page))?.id).toBe('lumi-input');
    expect((await active(page))?.onScreen).toBe(true);
  } finally {
    await setChat(token, { available: false });
  }
});

test('opens Messages on TV, sends an encrypted reply and restores room focus on Back', async ({ page }, testInfo) => {
  const token = `messages-${testInfo.project.name}-${Date.now()}`;
  await setE2ee(token, true);
  try {
    await boot(page, { path: '/messages', session: token });
    await expect(page.getByText('Unlock your messages')).toBeVisible();

    await page.evaluate(async () => {
      const kp = await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits']);
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('crimson-e2ee', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('keys')) req.result.createObjectStore('keys');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction('keys', 'readwrite');
          tx.objectStore('keys').put({ keyId: 'stub-key', privateKey: kp.privateKey }, 'device');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    });

    await page.reload();
    await expect.poll(async () => (await active(page))?.id).toBe('room-1');
    expect((await active(page))?.onScreen).toBe(true);

    await page.keyboard.press('Enter');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/messages/1');
    await expect.poll(async () => (await active(page))?.id).toBe('message-input');
    expect((await active(page))?.onScreen).toBe(true);

    await page.keyboard.type('Hello from TV');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Hello from TV')).toBeVisible();
    await expect(page.locator('[data-tv-id="message-input"]')).toHaveValue('');
    await expect.poll(async () => (await active(page))?.id).toBe('message-input');
    expect((await active(page))?.onScreen).toBe(true);

    await page.keyboard.press('Escape');
    await expect.poll(() => active(page)).toBeNull();

    await page.keyboard.press('Escape');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/messages');
    await expect.poll(async () => (await active(page))?.id).toBe('room-1');
    expect((await active(page))?.onScreen).toBe(true);
  } finally {
    await setE2ee(token, false);
  }
});
