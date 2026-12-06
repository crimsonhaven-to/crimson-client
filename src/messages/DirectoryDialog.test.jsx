import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({ directory: vi.fn(), openDirect: vi.fn() }));
vi.mock('./api', () => ({ messagesApi: api }));

const { default: DirectoryDialog } = await import('./DirectoryDialog');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const MEMBERS = [
  { handle: 'ami', username: 'Ami', you: false },
  { handle: 'ray', username: null, you: true },
];

let root;
let host;
let onClose;
let onOpened;

async function render() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/messages']}>
      <Routes>
        <Route path="/messages" element={<DirectoryDialog onClose={onClose} onOpened={onOpened} />} />
        <Route path="/messages/:roomId" element={<p id="opened">chat</p>} />
      </Routes>
    </MemoryRouter>,
  ));
}

const rows = () => [...host.querySelectorAll('li button')];

async function type(value) {
  const input = host.querySelector('input');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onClose = vi.fn();
  onOpened = vi.fn();
  api.directory.mockResolvedValue({ members: MEMBERS, total: 2 });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('DirectoryDialog', () => {
  it('lists members by name and handle, and you cannot message yourself', async () => {
    await render();
    await act(async () => vi.runAllTimers());
    expect(api.directory).toHaveBeenCalledWith({ q: '', limit: 50 });
    expect(rows().map((b) => b.textContent)).toEqual(['AAmi@ami', 'r@ray (you)']);
    expect(rows()[1].disabled).toBe(true);
  });

  it('searches once the typing pauses', async () => {
    await render();
    await act(async () => vi.runAllTimers());
    await type('@am');
    expect(api.directory).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTime(250));
    expect(api.directory).toHaveBeenLastCalledWith({ q: '@am', limit: 50 });
  });

  it('opens the private chat with the member tapped', async () => {
    api.openDirect.mockResolvedValue({ id: 42 });
    await render();
    await act(async () => vi.runAllTimers());
    await act(async () => rows()[0].click());
    expect(api.openDirect).toHaveBeenCalledWith('ami');
    expect(onOpened).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(host.querySelector('#opened')).not.toBeNull();
  });

  it('offers more members only when some are left', async () => {
    api.directory.mockResolvedValue({ members: MEMBERS, total: 60 });
    await render();
    await act(async () => vi.runAllTimers());
    expect(host.textContent).toContain('More members');
  });
});
