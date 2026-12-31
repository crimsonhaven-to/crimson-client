export async function boot(page, { tv = true, path = '/', session = true } = {}) {
  if (session) {
    const token = typeof session === 'string' ? session : 'stub-token';
    await page.addInitScript((value) => localStorage.setItem('crimson_session', value), token);
  }
  const query = tv ? `${path}${path.includes('?') ? '&' : '?'}tv=1` : path;
  await page.goto(query);
}

export const active = (page) => page.evaluate(() => {
  const element = document.activeElement;
  if (!element || element === document.body) return null;
  const row = element.closest('[data-tv-row]');
  return {
    tag: element.tagName,
    id: element.dataset.tvId ?? null,
    label: element.getAttribute('aria-label') ?? null,
    text: element.textContent.trim().slice(0, 40),
    row: row?.dataset.tvRow ?? null,
    inRow: row ? (() => {
      const r = element.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      return r.left >= bounds.left - 1 && r.right <= bounds.right + 1;
    })() : null,
    onScreen: (() => {
      const r = element.getBoundingClientRect();
      return r.top >= -1 && r.left >= -1 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1;
    })(),
  };
});

export async function pressUntil(page, key, predicate, limit = 30) {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press(key);
    const current = await active(page);
    if (predicate(current)) return current;
  }
  throw new Error(`pressing ${key} never reached the target, last=${JSON.stringify(await active(page))}`);
}

export const repeatKey = (page, key, times) => page.evaluate(({ key, times }) => {
  const target = document.activeElement ?? window;
  for (let i = 0; i < times; i += 1) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, repeat: i > 0, bubbles: true, cancelable: true }));
  }
}, { key, times });
