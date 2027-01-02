import { test, expect } from '@playwright/test';
import { boot, active, repeatKey, pressUntil } from './support/tv.js';

const video = (page) => page.locator('video');
const controlsInert = (page) => page.locator('[data-player-controls]').evaluate((el) => el.inert);
const currentTime = (page) => video(page).evaluate((el) => el.currentTime);
const mediaKey = (page, key) => page.evaluate((value) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
}, key);

async function bootPlayer(page) {
  await boot(page, { path: '/watch/1004/1/1' });
  await expect(video(page)).toHaveCount(1);
  await expect.poll(() => video(page).evaluate((el) => el.readyState), { timeout: 15_000 }).toBeGreaterThan(2);
  await expect.poll(() => video(page).evaluate((el) => el.paused), { timeout: 15_000 }).toBe(false);
  await expect.poll(() => controlsInert(page), { timeout: 8_000 }).toBe(true);
}

test('player hides its controls and handles seek, play and reveal on TV keys', async ({ page }) => {
  await bootPlayer(page);

  const start = await currentTime(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => currentTime(page)).toBeGreaterThan(start + 8);
  await expect(page.locator('[data-tv-readout]')).toBeVisible();
  await expect(page.locator('[data-tv-readout]')).toBeHidden({ timeout: 4_000 });

  const beforeLeft = await currentTime(page);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => currentTime(page)).toBeLessThan(beforeLeft - 8);

  // A burst of Right keys skips without going through the controls.
  await repeatKey(page, 'ArrowRight', 2);
  await expect.poll(() => currentTime(page)).toBeGreaterThan(25);

  await page.keyboard.press('Enter');
  await expect.poll(() => video(page).evaluate((el) => el.paused)).toBe(true);
  expect(await controlsInert(page)).toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => video(page).evaluate((el) => el.paused)).toBe(false);
  await page.waitForTimeout(400);
  expect(await controlsInert(page)).toBe(true);

  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  await expect.poll(() => controlsInert(page)).toBe(false);
  expect((await active(page))?.onScreen).toBe(true);

  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.id).toBe('player-seek');

  const beforeSeek = await currentTime(page);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => currentTime(page)).toBeLessThan(beforeSeek - 8);

  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');

  await page.keyboard.press('ArrowRight');
  const afterRight = await active(page);
  expect(afterRight?.row).toBe('player-controls');
  expect(afterRight?.inRow).toBe(true);

  await page.keyboard.press('Escape');
  await expect.poll(() => controlsInert(page)).toBe(true);
  expect(await active(page)).toBeNull();
});

test('media keys seek and toggle playback without showing the controls', async ({ page }) => {
  await bootPlayer(page);

  const start = await currentTime(page);
  await mediaKey(page, 'MediaFastForward');
  await expect.poll(() => currentTime(page)).toBeGreaterThan(start + 8);
  await expect(page.locator('[data-tv-readout]')).toBeVisible();

  const before = await currentTime(page);
  await mediaKey(page, 'MediaRewind');
  await expect.poll(() => currentTime(page)).toBeLessThan(before - 8);

  await mediaKey(page, 'MediaPlayPause');
  await expect.poll(() => video(page).evaluate((el) => el.paused)).toBe(true);
  expect(await controlsInert(page)).toBe(true);

  await mediaKey(page, 'MediaPlayPause');
  await expect.poll(() => video(page).evaluate((el) => el.paused)).toBe(false);
  expect(await controlsInert(page)).toBe(true);
});

test('controls row and player overlays stay keyboard reachable', async ({ page }) => {
  await bootPlayer(page);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  await expect(page.locator('[data-tv-id="player-play"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Download video' })).toHaveCount(0);

  const seen = [(await active(page)).id];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('ArrowRight');
    const current = await active(page);
    seen.push(current?.id);
    expect(current?.row).toBe('player-controls');
    expect(current?.onScreen).toBe(true);
    if (current?.id === 'player-settings') break;
  }
  expect(seen).toEqual(['player-play', 'player-back-10', 'player-forward-10', 'player-auto-next', 'player-episodes', 'player-settings']);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Stub Backup', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Stub Backup', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await active(page))?.id).toBe('player-settings');

  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episodes');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episode-1');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episodes');
});

async function playSecondEpisode(page) {
  const nextStream = page.waitForResponse(response => response.url().endsWith('/watch/1004/2'));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/watch\/1004\/1\/2/);
  await nextStream;
  await expect(page.getByRole('heading', { name: 'Episode 2', exact: true }).first()).toBeVisible();
  await expect.poll(() => video(page).evaluate(el => !el.paused && el.readyState >= 3)).toBe(true);
}

test('Down opens the episode list over fullscreen playback and OK changes episode', async ({ page }) => {
  await bootPlayer(page);
  await expect(video(page)).toHaveJSProperty('clientWidth', page.viewportSize().width);
  await expect(video(page)).toHaveJSProperty('clientHeight', page.viewportSize().height);
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episode-1');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episodes');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.id).toBe('player-episode-1');
  await page.keyboard.press('ArrowDown');
  expect(await active(page)).toMatchObject({ id: 'player-episode-2', onScreen: true });
  await playSecondEpisode(page);
  await expect(video(page)).toHaveJSProperty('clientHeight', page.viewportSize().height);
});

test('fullscreen toggle and inline episode grid work with only the remote', async ({ page }) => {
  await bootPlayer(page);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  const toggle = await pressUntil(page, 'ArrowRight', item => item?.id === 'player-fullscreen', 8);
  expect(toggle.onScreen).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-tv-fullscreen]')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-tv-fullscreen]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  const episode = await pressUntil(page, 'ArrowDown', item => item?.row === 'episodes', 5);
  expect(episode.onScreen).toBe(true);
  await expect.poll(() => controlsInert(page)).toBe(true);
  await page.keyboard.press('ArrowLeft');
  expect(await active(page)).toMatchObject({ id: 'episode-1', onScreen: true });
  await page.keyboard.press('ArrowRight');
  expect(await active(page)).toMatchObject({ id: 'episode-2', onScreen: true });
  await playSecondEpisode(page);
});

test('Up returns from the inline grid after controls fade', async ({ page }) => {
  await bootPlayer(page);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  await pressUntil(page, 'ArrowDown', item => item?.row === 'episodes', 5);
  await expect.poll(() => controlsInert(page)).toBe(true);
  await pressUntil(page, 'ArrowUp', item => item?.row?.startsWith('player-'), 5);
  if ((await active(page))?.id === 'player-seek') await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await active(page))?.id).toBe('player-play');
  expect((await active(page)).onScreen).toBe(true);
});
