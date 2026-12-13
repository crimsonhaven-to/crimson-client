import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

const apiJsonMock = vi.fn();
const navigateMock = vi.fn();
const useMusicPlaylistMock = vi.fn();

vi.mock('../api/client', () => ({
  apiJson: (...args) => apiJsonMock(...args),
  usePublicConfig: () => ({}),
}));
vi.mock('../account/profile', () => ({ useProfile: () => null }));
vi.mock('../lumi/hooks', () => ({ useLumiStatus: () => null }));
vi.mock('react-router-dom', () => ({
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>,
  useLocation: () => ({ pathname: '/music/playlist/1', state: null }),
  useNavigate: () => navigateMock,
  useParams: () => ({ id: '1' }),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));
vi.mock('./downloads', () => ({
  refreshDownload: vi.fn(),
  savedPlaylist: () => null,
  useDownloads: () => ({ saved: {}, stored: new Set() }),
}));
vi.mock('./player', () => ({
  currentTrack: () => null,
  playTracks: vi.fn(),
  toggle: vi.fn(),
  useMusicPlayer: () => ({ playing: false, source: null }),
}));
vi.mock('./hooks', async () => {
  const actual = await vi.importActual('./hooks');
  return {
    ...actual,
    useMusicPlaylist: (...args) => useMusicPlaylistMock(...args),
  };
});

const { musicApi } = await import('./hooks');
const { default: ImportPanel } = await import('./ImportPanel');
const { default: AddSongsDialog } = await import('./AddSongsDialog');
const { default: MusicPlaylist } = await import('./MusicPlaylist');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;

beforeEach(() => {
  apiJsonMock.mockReset();
  navigateMock.mockReset();
  useMusicPlaylistMock.mockReset();
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  document.body.innerHTML = '';
});

function mount(element) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(element));
  return host;
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function submitForm(form) {
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
}

describe('musicApi YouTube endpoints', () => {
  it('omits limit when unset and includes it when provided', async () => {
    apiJsonMock.mockResolvedValue({ success: true });

    await musicApi.importYoutubePlaylist('https://www.youtube.com/playlist?list=PL1');
    expect(apiJsonMock).toHaveBeenLastCalledWith('/music/playlists/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=PL1' },
    });

    await musicApi.importYoutubePlaylist('https://www.youtube.com/playlist?list=RD1', 15);
    expect(apiJsonMock).toHaveBeenLastCalledWith('/music/playlists/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=RD1', limit: 15 },
    });

    await musicApi.addYoutubePlaylist(7, 'https://www.youtube.com/playlist?list=PL2', null);
    expect(apiJsonMock).toHaveBeenLastCalledWith('/music/playlists/7/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=PL2' },
    });

    await musicApi.addYoutubePlaylist(7, 'https://www.youtube.com/playlist?list=RD2', 30);
    expect(apiJsonMock).toHaveBeenLastCalledWith('/music/playlists/7/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=RD2', limit: 30 },
    });
  });
});

describe('ImportPanel YouTube section', () => {
  it('imports a normal YouTube playlist without limit and navigates to it', async () => {
    apiJsonMock.mockResolvedValue({ success: true, playlist: { id: 42 } });
    const host = mount(<ImportPanel connected={false} />);

    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    expect(ytInput).not.toBeNull();
    setInputValue(ytInput, 'https://www.youtube.com/playlist?list=PLabc');
    expect(host.querySelector('input[type="number"]')).toBeNull();

    await submitForm(ytInput.closest('form'));
    expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=PLabc' },
    });
    expect(navigateMock).toHaveBeenCalledWith('/music/playlist/42');
  });

  it('asks for song count on generated links and sends the chosen limit', async () => {
    apiJsonMock.mockResolvedValue({ success: true, playlist: { id: 99 } });
    const host = mount(<ImportPanel connected={false} />);

    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    setInputValue(ytInput, 'https://music.youtube.com/playlist?list=RDAMVM123');

    const countInput = host.querySelector('input[type="number"]');
    expect(countInput).not.toBeNull();
    expect(countInput.value).toBe('25');
    expect(host.textContent).toContain('Songs to take');
    expect(host.textContent).toContain('not kept in sync');

    setInputValue(countInput, '12');
    await submitForm(ytInput.closest('form'));
    expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/youtube', {
      json: { url: 'https://music.youtube.com/playlist?list=RDAMVM123', limit: 12 },
    });
    expect(navigateMock).toHaveBeenCalledWith('/music/playlist/99');
  });

  it('shows errors inline when import fails', async () => {
    apiJsonMock.mockRejectedValue(new Error('Could not read that playlist.'));
    const host = mount(<ImportPanel connected={false} />);

    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    setInputValue(ytInput, 'https://www.youtube.com/playlist?list=PLbroken');
    await submitForm(ytInput.closest('form'));

    expect(host.textContent).toContain('Could not read that playlist.');
    expect(navigateMock).not.toHaveBeenCalled();
  });
});

describe('AddSongsDialog YouTube section', () => {
  it('adds songs from a YouTube playlist, reports duplicates, calls onAdded, and stays open', async () => {
    apiJsonMock.mockResolvedValue({ success: true, total: 5, added: 3, playlist: { id: 7 } });
    const onAdded = vi.fn();
    const onClose = vi.fn();
    const host = mount(<AddSongsDialog playlist={{ id: 7, name: 'Road trip' }} onAdded={onAdded} onClose={onClose} />);

    expect(host.textContent).toContain('Or add a YouTube playlist');
    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    setInputValue(ytInput, 'https://www.youtube.com/watch?v=abc&start_radio=1');

    const countInput = host.querySelector('input[type="number"]');
    expect(countInput).not.toBeNull();
    expect(countInput.value).toBe('25');

    await submitForm(ytInput.closest('form'));
    expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/7/youtube', {
      json: { url: 'https://www.youtube.com/watch?v=abc&start_radio=1', limit: 25 },
    });
    expect(host.textContent).toContain('Added 3 songs (2 already here).');
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('omits the already-here note when every song is new', async () => {
    apiJsonMock.mockResolvedValue({ success: true, total: 4, added: 4, playlist: { id: 7 } });
    const onAdded = vi.fn();
    const host = mount(<AddSongsDialog playlist={{ id: 7, name: 'Road trip' }} onAdded={onAdded} onClose={vi.fn()} />);

    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    setInputValue(ytInput, 'https://www.youtube.com/playlist?list=PLnew');
    await submitForm(ytInput.closest('form'));

    expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/7/youtube', {
      json: { url: 'https://www.youtube.com/playlist?list=PLnew' },
    });
    expect(host.textContent).toContain('Added 4 songs.');
    expect(host.textContent).not.toContain('already here');
  });

  it('shows errors inline without closing the dialog', async () => {
    apiJsonMock.mockRejectedValue(new Error('Invalid YouTube link.'));
    const onAdded = vi.fn();
    const onClose = vi.fn();
    const host = mount(<AddSongsDialog playlist={{ id: 7, name: 'Road trip' }} onAdded={onAdded} onClose={onClose} />);

    const ytInput = host.querySelector('input[placeholder="https://www.youtube.com/playlist?list=..."]');
    setInputValue(ytInput, 'https://www.youtube.com/playlist?list=PLbad');
    await submitForm(ytInput.closest('form'));

    expect(host.textContent).toContain('Invalid YouTube link.');
    expect(onAdded).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('MusicPlaylist YouTube behaviour', () => {
  const basePlaylist = {
    id: 1,
    name: 'Mix',
    source: 'youtube',
    sync_enabled: true,
    cover_url: null,
    last_error: null,
  };

  it('shows sync controls for normal YouTube playlists', () => {
    useMusicPlaylistMock.mockReturnValue({
      loading: false,
      error: null,
      reload: vi.fn(),
      playlist: { ...basePlaylist, generated: false },
      tracks: [],
    });
    const host = mount(<MusicPlaylist />);
    expect(host.textContent).toContain('YouTube');
    expect(host.textContent).toContain('Sync now');
    expect(host.textContent).toContain('Keep in sync');
  });

  it('hides sync controls and explains why for generated YouTube playlists', () => {
    useMusicPlaylistMock.mockReturnValue({
      loading: false,
      error: null,
      reload: vi.fn(),
      playlist: { ...basePlaylist, generated: true, sync_enabled: false },
      tracks: [],
    });
    const host = mount(<MusicPlaylist />);
    expect(host.textContent).toContain('YouTube');
    expect(host.textContent).not.toContain('Sync now');
    expect(host.textContent).not.toContain('Keep in sync');
    expect(host.textContent).toContain('YouTube generates this playlist, so it is not kept in sync.');
  });
});
