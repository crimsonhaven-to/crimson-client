import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import ErrorBoundary from './ErrorBoundary';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../account/theme', () => ({ themedAsset: () => '/lumi.png' }));

function Broken() {
  throw new TypeError('favorites went missing');
}

let root;
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function render(children) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<ErrorBoundary>{children}</ErrorBoundary>));
  return host;
}

describe('ErrorBoundary', () => {
  it('renders its children while nothing throws', () => {
    const host = render(<p>fine</p>);
    expect(host.textContent).toBe('fine');
  });

  it('shows what threw, where, so a tester can report it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = render(<Broken />);
    const details = host.querySelector('details pre').textContent;
    expect(host.textContent).toContain('A shadow fell across the corridor');
    expect(details).toContain('TypeError: favorites went missing');
    expect(details).toContain('Component stack:');
    expect(details).toContain('Broken');
  });
});
