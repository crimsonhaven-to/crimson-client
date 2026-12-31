import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import { TvFocusProvider } from '../tv/TvFocusProvider';
import WelcomeTour from './WelcomeTour';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let publicConfig = {};
let lumiStatus = null;
vi.mock('../api/client', () => ({ usePublicConfig: () => publicConfig }));
vi.mock('../lumi/hooks', () => ({ useLumiStatus: () => lumiStatus }));
vi.mock('../account/theme', () => ({ useThemedAsset: () => '/lumi.png' }));

let root;
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  localStorage.clear();
});

function renderSteps({ musicEnabled = false, tv = false } = {}) {
  if (tv) localStorage.setItem('crimson:tv', '1');
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    const content = <WelcomeTour musicEnabled={musicEnabled} onClose={() => {}} />;
    root.render(
      <MemoryRouter>
        {tv ? <TvFocusProvider>{content}</TvFocusProvider> : content}
      </MemoryRouter>,
    );
  });
  const dots = host.querySelectorAll('button[aria-label^="Go to step"]');
  const seen = [];
  for (const dot of dots) {
    act(() => dot.click());
    seen.push({
      title: host.querySelector('h2').textContent,
      body: host.querySelector('h2').closest('div').parentElement.querySelector('p').textContent,
    });
  }
  return { host, seen };
}

function titles(opts) {
  return renderSteps(opts).seen.map((s) => s.title);
}

describe('WelcomeTour', () => {
  it('leaves out the steps for features this viewer does not have', () => {
    publicConfig = {};
    lumiStatus = { available: false };
    const seen = titles();
    expect(seen).not.toContain('A Song for the Dark');
    expect(seen).not.toContain('Whisper to Me');
    expect(seen[0]).toBe('Welcome to the Haven');
    expect(seen.at(-1)).toBe('The Night Is Yours');
  });

  it('introduces music and the Lumi chat when both are live', () => {
    publicConfig = { live_tv_enabled: true, local_library_enabled: true };
    lumiStatus = { available: true };
    const seen = titles({ musicEnabled: true });
    expect(seen).toContain('A Song for the Dark');
    expect(seen).toContain('Whisper to Me');
    expect(seen).toHaveLength(11);
  });

  it('adapts steps and copy for TV mode while keeping Lumi conditional', () => {
    publicConfig = { live_tv_enabled: true, local_library_enabled: true };
    lumiStatus = { available: true };
    const { seen } = renderSteps({ musicEnabled: true, tv: true });
    const names = seen.map((s) => s.title);
    const allText = seen.map((s) => s.body).join(' ');

    expect(names).toContain('Built for Your Remote');
    expect(names).not.toContain('The Crimson Companion');
    expect(names).toContain('Whisper to Me');
    expect(allText).not.toContain('Discord Presence');
    expect(allText).not.toContain('corner of any page');
    expect(allText).toContain('system keyboard');
  });

  it('omits Lumi chat on TV when unavailable and skips window arrow stepping', () => {
    publicConfig = {};
    lumiStatus = { available: false };
    localStorage.setItem('crimson:tv', '1');
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root.render(
        <MemoryRouter>
          <TvFocusProvider>
            <WelcomeTour musicEnabled={false} onClose={() => {}} />
          </TvFocusProvider>
        </MemoryRouter>,
      );
    });

    expect(host.querySelector('h2').textContent).toBe('Welcome to the Haven');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('h2').textContent).toBe('Welcome to the Haven');
    expect([...host.querySelectorAll('button[aria-label^="Go to step"]')].every((btn) => btn.tabIndex === -1)).toBe(true);
  });
});
