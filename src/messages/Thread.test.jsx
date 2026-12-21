import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({
  messages: vi.fn(),
  markRead: vi.fn(),
  roomKeys: vi.fn(),
}));
const sealed = vi.hoisted(() => ({
  openForDisplay: vi.fn(async (roomId, m) => ({ sealed: 'encrypted', ...m })),
  sendSealed: vi.fn(),
  changedKeys: vi.fn(() => []),
  rememberKeys: vi.fn(),
}));
vi.mock('./api', () => ({ messagesApi: api }));
vi.mock('./sealed', () => sealed);
vi.mock('./unread', () => ({ refreshUnread: vi.fn() }));

const { default: Thread } = await import('./Thread');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const room = { id: 10, kind: 'group', name: 'Gang', members: [{ handle: 'ray' }, { handle: 'ami' }] };
const msg = (id, extra = {}) => ({
  id, body: `m${id}`, attachment: null, created_at: '2026-11-20T10:00:00Z', mine: false,
  sender: { handle: 'ami', username: null }, ...extra,
});

let root;
let host;
let onRead;
let onSent;

async function render() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(
    <MemoryRouter>
      <Thread room={room} me="ray" onRead={onRead} onSent={onSent} onOpenSettings={() => {}} />
    </MemoryRouter>,
  ));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  onRead = vi.fn();
  onSent = vi.fn();
  api.markRead.mockResolvedValue({});
  api.roomKeys.mockResolvedValue([{ handle: 'ray', key_id: 'a'.repeat(32) }, { handle: 'ami', key_id: 'b'.repeat(32) }]);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.clearAllMocks();
});

const bodies = () => [...host.querySelectorAll('li p.whitespace-pre-wrap')].map((p) => p.textContent);

describe('Thread', () => {
  it('loads the newest page and marks it read', async () => {
    api.messages.mockResolvedValue([msg(1), msg(2)]);
    await render();
    expect(api.messages).toHaveBeenCalledWith(10, { limit: 50 });
    expect(bodies()).toEqual(['m1', 'm2']);
    expect(api.markRead).toHaveBeenCalledWith(10, 2);
    expect(onRead).toHaveBeenCalledWith(10);
  });

  it('names the sender in a group once per run of their messages', async () => {
    api.messages.mockResolvedValue([msg(1), msg(2), msg(3, { mine: true, sender: { handle: 'ray' } })]);
    await render();
    const names = [...host.querySelectorAll('li p.text-\\[10px\\].font-black')].map((p) => p.textContent);
    expect(names).toEqual(['@ami']);
  });

  it('polls for messages after the newest one and skips repeats', async () => {
    api.messages.mockResolvedValueOnce([msg(1)]);
    await render();
    api.messages.mockResolvedValueOnce([msg(1), msg(2)]);
    await act(async () => vi.advanceTimersByTime(4000));
    expect(api.messages).toHaveBeenLastCalledWith(10, { after: 1 });
    expect(bodies()).toEqual(['m1', 'm2']);
  });

  it('sends a message and shows it', async () => {
    api.messages.mockResolvedValue([]);
    sealed.sendSealed.mockResolvedValue(msg(5, { body: 'hello', mine: true, sender: { handle: 'ray' } }));
    await render();
    const input = host.querySelector('input');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '  hello ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(sealed.sendSealed).toHaveBeenCalledWith(10, { body: 'hello', attachment: null });
    expect(bodies()).toEqual(['hello']);
    expect(input.value).toBe('');
    expect(onSent).toHaveBeenCalled();
  });

  it('opens every message it shows with the room it came from', async () => {
    api.messages.mockResolvedValue([msg(1)]);
    await render();
    expect(sealed.openForDisplay).toHaveBeenCalledWith(10, msg(1));
  });

  it('says when a message was not sent to this key or was never encrypted', async () => {
    api.messages.mockResolvedValue([msg(1), msg(2), msg(3)]);
    sealed.openForDisplay
      .mockImplementationOnce(async (_, m) => ({ ...m, body: '', sealed: 'unreadable' }))
      .mockImplementationOnce(async (_, m) => ({ ...m, sealed: 'plain' }));
    await render();
    expect(host.textContent).toContain('not sent to your current key');
    expect(host.textContent).toContain('Not encrypted');
    expect(bodies()).toEqual(['m2', 'm3']);
  });

  it('names who has no key yet, since nothing can be sent until they do', async () => {
    api.messages.mockResolvedValue([]);
    api.roomKeys.mockResolvedValue([{ handle: 'ray', key_id: 'a'.repeat(32) }, { handle: 'ami', key_id: null }]);
    await render();
    expect(host.textContent).toContain('@ami has not set up encrypted messages yet');
  });

  it('points out a member whose key changed', async () => {
    api.messages.mockResolvedValue([]);
    sealed.changedKeys.mockReturnValueOnce(['ami']);
    await render();
    expect(host.textContent).toContain('@ami got a new security code');
    expect(sealed.rememberKeys).not.toHaveBeenCalled();
  });

  it('offers older messages only when a full page came back', async () => {
    api.messages.mockResolvedValue(Array.from({ length: 50 }, (_, i) => msg(i + 1)));
    await render();
    expect(host.textContent).toContain('Earlier messages');
  });
});
