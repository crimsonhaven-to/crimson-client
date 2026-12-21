import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { apiFetch } from '../api/client';
import TitleSearch from './TitleSearch';

vi.mock('../api/client', () => ({ apiFetch: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let input;
const onSelect = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root.render(<TitleSearch onSelect={onSelect} />));
  input = document.querySelector('input');
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.resetAllMocks();
});

async function type(value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(() => vi.advanceTimersByTimeAsync(300));
}

function matches(...titles) {
  return { ok: true, json: async () => ({ suggestions: titles.map(title => ({ title })) }) };
}

it('keeps the keyboard selection when a higher priority catalogue arrives late', async () => {
  const local = Promise.withResolvers();
  apiFetch.mockImplementation(async path => {
    if (path.startsWith('/search/local')) return local.promise;
    if (path.startsWith('/search/movies')) return matches('Dune', 'Dune: Part Two');
    return matches();
  });
  await type('Dune');
  expect(document.querySelectorAll('[role=option]')).toHaveLength(2);
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
  await act(async () => local.resolve(matches('Local Dune')));
  expect(document.querySelector('[role=option]').textContent).toContain('Local Dune');
  act(() => document.querySelector('button[type=submit]').click());
  expect(onSelect).toHaveBeenCalledWith({ title: 'Dune: Part Two', kind: 'movie' });
});

it('ignores obsolete responses and waits for three characters before searching', async () => {
  const first = Promise.withResolvers();
  apiFetch.mockImplementation(async path => path.endsWith('old') ? first.promise : matches('New title'));
  await type('ol');
  expect(apiFetch).not.toHaveBeenCalled();
  await type('old');
  await type('new');
  await act(async () => first.resolve(matches('Old title')));
  expect(document.body.textContent).not.toContain('Old title');
  expect(document.body.textContent).toContain('New title');
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(input.getAttribute('aria-expanded')).toBe('false');
});
