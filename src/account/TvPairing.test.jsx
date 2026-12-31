import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PUBKEY_KEY, SESSION_KEY } from '../api/client';
import { TvFocusProvider } from '../tv';
import LoginWall from './Login';
import TvPairing from './TvPairing';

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

describe('TvPairing', () => {
  it('starts pairing, renders the code and SVG QR, and completes sign-in on approval', async () => {
    vi.useFakeTimers();
    window.CrimsonNative = { platform: 'androidtv', appVersion: '2.1.0' };

    let pollCount = 0;
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).endsWith('/auth/device/start')) {
        expect(JSON.parse(init.body)).toEqual({ device_name: 'Crimson TV 2.1.0' });
        return {
          ok: true,
          status: 200,
          json: async () => ({
            device_code: 'dev-code-1',
            user_code: 'ABCD-EFGH',
            expires_in: 600,
            interval: 3,
            verification_uri: 'https://crimsonhaven.to/pair',
            verification_uri_complete: 'https://crimsonhaven.to/pair?code=ABCD-EFGH',
          }),
        };
      }
      if (String(url).endsWith('/auth/device/token')) {
        pollCount += 1;
        if (pollCount === 1) {
          return { ok: true, status: 200, json: async () => ({ status: 'pending' }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            status: 'approved',
            session_token: 'tv-session-999',
            expires_at: '2027-01-01T00:00:00Z',
            user: { user_id: 1, public_key: 'pub-abc' },
          }),
        };
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    globalThis.fetch = fetchMock;

    await mount(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<TvPairing onUseEmail={() => {}} />} />
          <Route path="/" element={<div data-testid="home">Home</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(host.textContent).toContain('ABCD-EFGH');
    expect(host.textContent).toContain('crimsonhaven.to/pair');
    const svg = host.querySelector('svg[role="img"]');
    expect(svg).not.toBeNull();
    expect(svg.querySelector('path')?.getAttribute('d')).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(pollCount).toBe(1);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(localStorage.getItem(SESSION_KEY)).toBe('tv-session-999');
    expect(localStorage.getItem(PUBKEY_KEY)).toBe('pub-abc');
    expect(host.querySelector('[data-testid="home"]')).not.toBeNull();

    // Polling stops once approved.
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(pollCount).toBe(2);
  });

  it('shows Code expired on 410 and fetches a new code on retry', async () => {
    vi.useFakeTimers();
    let starts = 0;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).endsWith('/auth/device/start')) {
        starts += 1;
        const userCode = starts === 1 ? 'AAAA-BBBB' : 'CCCC-DDDD';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            device_code: `dev-${starts}`,
            user_code: userCode,
            expires_in: 600,
            interval: 3,
            verification_uri: 'https://crimsonhaven.to/pair',
            verification_uri_complete: `https://crimsonhaven.to/pair?code=${userCode}`,
          }),
        };
      }
      if (String(url).endsWith('/auth/device/token')) {
        return { ok: false, status: 410, json: async () => ({}) };
      }
      throw new Error(`unexpected fetch ${url}`);
    });

    await mount(
      <MemoryRouter>
        <TvPairing onUseEmail={() => {}} />
      </MemoryRouter>,
    );

    expect(host.textContent).toContain('AAAA-BBBB');

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(host.textContent).toContain('Code expired');
    const retryBtn = host.querySelector('[data-tv-id="pair-refresh"]');
    expect(retryBtn).not.toBeNull();
    expect(retryBtn.hasAttribute('data-tv-default')).toBe(true);

    await act(async () => { retryBtn.click(); });
    expect(host.textContent).toContain('CCCC-DDDD');
  });
});

function LocationEcho() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

describe('LoginWall TV pairing and /pair return', () => {
  it('defaults to pairing in TV mode and toggles to email login and back', async () => {
    localStorage.setItem('crimson:tv', '1');
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).endsWith('/auth/device/start')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            device_code: 'dev-tv-1',
            user_code: 'WXYZ-1234',
            expires_in: 600,
            interval: 5,
            verification_uri: 'https://crimsonhaven.to/pair',
            verification_uri_complete: 'https://crimsonhaven.to/pair?code=WXYZ-1234',
          }),
        };
      }
      if (String(url).endsWith('/config')) {
        return { ok: true, status: 200, json: async () => ({ demo_mode: false }) };
      }
      return { ok: true, status: 200, json: async () => ({ status: 'pending' }) };
    });

    await mount(
      <MemoryRouter initialEntries={['/']}>
        <TvFocusProvider>
          <LoginWall />
        </TvFocusProvider>
      </MemoryRouter>,
    );

    expect(host.textContent).toContain('WXYZ-1234');
    const emailBtn = host.querySelector('[data-tv-id="pair-email-fallback"]');
    expect(emailBtn).not.toBeNull();

    await act(async () => { emailBtn.click(); });
    expect(host.querySelector('input[aria-label="Email address"]')).not.toBeNull();
    const backToPair = host.querySelector('[data-tv-id="login-pair-back"]');
    expect(backToPair).not.toBeNull();

    await act(async () => { backToPair.click(); });
    expect(host.textContent).toContain('WXYZ-1234');
  });

  it('keeps ordinary browser login and returns to /pair?code=... after signing in', async () => {
    const startCalls = [];
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).endsWith('/auth/device/start')) {
        startCalls.push(url);
      }
      if (String(url).endsWith('/config')) {
        return { ok: true, status: 200, json: async () => ({ demo_mode: false }) };
      }
      if (String(url).endsWith('/auth/email/login')) {
        return { ok: true, status: 200, json: async () => ({ session_token: 'phone-token' }) };
      }
      if (String(url).endsWith('/e2ee/keys')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    await mount(
      <MemoryRouter initialEntries={['/pair?code=ABCD-EFGH']}>
        <TvFocusProvider>
          <Routes>
            <Route path="/pair" element={<><LoginWall /><LocationEcho /></>} />
            <Route path="*" element={<LocationEcho />} />
          </Routes>
        </TvFocusProvider>
      </MemoryRouter>,
    );

    expect(startCalls).toHaveLength(0);
    const emailInput = host.querySelector('input[aria-label="Email address"]');
    const pwInput = host.querySelector('input[aria-label="Password"]');
    expect(emailInput).not.toBeNull();
    expect(pwInput).not.toBeNull();

    const setValue = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    await act(async () => {
      setValue(emailInput, 'member@example.com');
      setValue(pwInput, 'supersecretpw');
    });

    const form = host.querySelector('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(localStorage.getItem(SESSION_KEY)).toBe('phone-token');
    expect(host.querySelector('[data-testid="location"]').textContent).toBe('/pair?code=ABCD-EFGH');
  });
});
