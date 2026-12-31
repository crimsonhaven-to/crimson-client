import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ newMessages: vi.fn(), mintNotifyToken: vi.fn() }));
const system = vi.hoisted(() => ({
  showSystemNotification: vi.fn(() => Promise.resolve()),
  onNotificationOpen: vi.fn(() => () => {}),
  setAppBadge: vi.fn(),
  backgroundChecks: {
    supported: vi.fn(() => false),
    start: vi.fn(() => Promise.resolve()),
    stop: vi.fn(() => Promise.resolve()),
    sync: vi.fn((id) => Promise.resolve(id)),
  },
}));
vi.mock('./api', () => ({ messagesApi: api }));
vi.mock('./systemNotifications', () => system);
vi.mock('./unread', () => ({ refreshUnread: vi.fn(), useUnreadCount: () => 0 }));
vi.mock('../account/profile', () => ({ useProfile: () => ({ handle: 'ray' }) }));

const { default: MessageNotifier } = await import('./MessageNotifier');
const { setNotifyPrefs } = await import('./notifyPrefs');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const popup = { id: 9, room_id: 4, title: 'Ami', text: 'hey' };
let root;
let host;

async function render(path = '/') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}><MessageNotifier /></MemoryRouter>));
}

async function nextCheck() {
  await act(async () => vi.advanceTimersByTime(30000));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
  localStorage.clear();
  api.newMessages.mockResolvedValueOnce({ messages: [], latest_id: 8 }).mockResolvedValue({ messages: [popup], latest_id: 9 });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('MessageNotifier', () => {
  it('starts from the newest id instead of replaying the backlog', async () => {
    await render();
    expect(api.newMessages).toHaveBeenCalledWith(undefined);
    await nextCheck();
    expect(api.newMessages).toHaveBeenLastCalledWith(8);
  });

  it('shows a toast while the app is in front', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    await render();
    await nextCheck();
    expect(host.textContent).toContain('Ami');
    expect(host.textContent).toContain('hey');
    expect(system.showSystemNotification).not.toHaveBeenCalled();
  });

  it('pops up in the system when the app is not in front and popups are on', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    setNotifyPrefs({ enabled: true, previews: false });
    await render();
    await nextCheck();
    expect(system.showSystemNotification).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Ami', text: 'New message', route: '/messages/4' }),
    );
  });

  it('stays quiet in the background with popups off', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    await render();
    await nextCheck();
    expect(system.showSystemNotification).not.toHaveBeenCalled();
    expect(host.textContent).toBe('');
  });

  it('does not poll or notify on a TV', async () => {
    localStorage.setItem('crimson:tv', '1');
    setNotifyPrefs({ enabled: true });
    await render();
    await nextCheck();
    expect(api.newMessages).not.toHaveBeenCalled();
    expect(system.showSystemNotification).not.toHaveBeenCalled();
    expect(system.backgroundChecks.start).not.toHaveBeenCalled();
    expect(host.textContent).toBe('');
  });

  it('shares the last shown id with the Android background check', async () => {
    system.backgroundChecks.sync.mockImplementation((id) => Promise.resolve(Math.max(id, 9)));
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    setNotifyPrefs({ enabled: true });
    await render();
    await nextCheck();
    expect(api.newMessages).toHaveBeenLastCalledWith(9);
  });
});
