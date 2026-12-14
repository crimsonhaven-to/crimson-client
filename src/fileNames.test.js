// @vitest-environment node
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// macOS builds (the iOS app's) resolve imports case-insensitively, so
// './Watchlists' once picked watchlists.js over Watchlists.jsx there and the
// page shipped without its component. Linux never notices such a pair.
describe('source file names', () => {
  it('never differ only in case', () => {
    const src = fileURLToPath(new URL('.', import.meta.url));
    const seen = new Map();
    const clashes = [];
    for (const file of readdirSync(src, { recursive: true })) {
      const module = file.replace(/(\.test)?\.[jt]sx?$/, '');
      const key = module.toLowerCase();
      if (seen.has(key) && seen.get(key) !== module) clashes.push(`${seen.get(key)} / ${module}`);
      else seen.set(key, module);
    }
    expect(clashes).toEqual([]);
  });
});
