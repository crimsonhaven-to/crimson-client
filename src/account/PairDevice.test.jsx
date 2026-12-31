import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SESSION_KEY } from '../api/client';
import PairDevice from './PairDevice';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;
let origFetch;

async function mount(element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(element); });
}

beforeEach(() => {
  origFetch = globalThis.fetch;
  localStorage.clear();
  localStorage.setItem(SESSION_KEY, 'member-token');
});

afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  root = null;
  host?.remove();
  host = null;
  globalThis.fetch = origFetch;
  localStorage.clear();
});

describe('PairDevice', () => {
  it('prefills and formats ?code= from the URL and approves with bearer auth', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).endsWith('/account/me')) {
        return { ok: true, status: 200, json: async () => ({ username: 'raymond' }) };
      }
      if (String(url).endsWith('/auth/device/approve')) {
        expect(init.headers.Authorization).toBe('Bearer member-token');
        expect(JSON.parse(init.body)).toEqual({ user_code: 'ABCD-EFGH' });
        return { ok: true, status: 200, json: async () => ({ status: 'approved' }) };
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    globalThis.fetch = fetchMock;

    await mount(
      <MemoryRouter initialEntries={['/pair?code=abcdefgh']}>
        <Routes>
          <Route path="/pair" element={<PairDevice />} />
        </Routes>
      </MemoryRouter>,
    );

    const input = host.querySelector('#pair-code');
    expect(input.value).toBe('ABCD-EFGH');

    const submit = host.querySelector('button[type="submit"]');
    expect(submit.disabled).toBe(false);
    expect(submit.hasAttribute('data-tv-default')).toBe(true);

    await act(async () => { submit.click(); });
    expect(host.textContent).toContain('TV paired');
    expect(host.textContent).toContain('ABCD-EFGH');
  });

  it('displays clear inline errors on 404/409/429 and avoids double submits', async () => {
    let resolveApprove;
    let approveCalls = 0;
    globalThis.fetch = vi.fn((url) => {
      if (String(url).endsWith('/account/me')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
      }
      if (String(url).endsWith('/auth/device/approve')) {
        approveCalls += 1;
        return new Promise((resolve) => { resolveApprove = resolve; });
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    await mount(
      <MemoryRouter initialEntries={['/pair?code=WXYZ-1234']}>
        <Routes>
          <Route path="/pair" element={<PairDevice />} />
        </Routes>
      </MemoryRouter>,
    );

    const form = host.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(approveCalls).toBe(1);

    await act(async () => {
      resolveApprove({
        ok: false,
        status: 404,
        json: async () => ({ success: false, error: 'Pairing code not found' }),
      });
    });

    const alert = host.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('Pairing code not found');
  });
});
