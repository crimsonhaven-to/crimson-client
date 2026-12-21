import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const client = vi.hoisted(() => ({ apiJson: vi.fn() }));
vi.mock('../api/client', () => client);

const { default: Notices } = await import('./Notices');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const notice = (id, extra = {}) => ({ id, title: null, body: `notice ${id}`, level: 'info', ...extra });
let root;
let host;

async function render() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<Notices />));
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('Notices', () => {
  it('shows the live notices, urgent ones as alerts', async () => {
    client.apiJson.mockResolvedValue({ notices: [notice(1), notice(2, { level: 'critical', title: 'Down at 9' })] });
    await render();
    expect(client.apiJson).toHaveBeenCalledWith('/notices');
    expect(host.textContent).toContain('notice 1');
    expect(host.querySelector('[role="alert"]').textContent).toContain('Down at 9');
  });

  it('remembers a dismissal and forgets ids that are no longer live', async () => {
    localStorage.setItem('crimson:notices:dismissed', JSON.stringify([99]));
    client.apiJson.mockResolvedValue({ notices: [notice(1), notice(2)] });
    await render();
    await act(async () => host.querySelector('button[aria-label="Dismiss notice"]').click());
    expect(host.textContent).not.toContain('notice 1');
    expect(host.textContent).toContain('notice 2');
    expect(JSON.parse(localStorage.getItem('crimson:notices:dismissed'))).toEqual([1]);
  });

  it('renders nothing when there is nothing to say', async () => {
    client.apiJson.mockResolvedValue({ notices: [] });
    await render();
    expect(host.innerHTML).toBe('');
  });
});
