import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const apiJsonMock = vi.fn();

vi.mock('../api/client', () => ({
  apiJson: (...args) => apiJsonMock(...args),
  usePublicConfig: () => ({}),
}));
vi.mock('../account/profile', () => ({ useProfile: () => null }));
vi.mock('../lumi/hooks', () => ({ useLumiStatus: () => null }));
vi.mock('./downloads', () => ({
  refreshDownload: vi.fn(),
  savedPlaylist: () => null,
  useDownloads: () => ({ saved: {}, stored: new Set() }),
}));

const { default: MusicPlaylist } = await import('./MusicPlaylist');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const playlist = (id, name, source) => ({
  id, name, source, cover_url: null, track_count: 2, ready_count: 2, review_count: 0, problem_count: 0, removed_count: 0,
});
const track = (id, title) => ({
  id, title, artists: ['Band'], album: '', duration_ms: 1000, status: 'ready', cover_url: null, stream_url: `/s/${id}`,
});

const IMPORTED = playlist(1, 'Liked Songs', 'spotify');
const LIBRARY = [IMPORTED, playlist(2, 'Road trip', 'local'), playlist(3, 'Chart hits', 'csv')];

let root;
let host;
let library;
let addResponse;

beforeEach(() => {
  library = LIBRARY;
  addResponse = () => Promise.resolve({ success: true, added: 1 });
  apiJsonMock.mockReset();
  apiJsonMock.mockImplementation((path) => {
    if (path === '/music/playlists') return Promise.resolve({ playlists: library });
    if (path === '/music/playlists/1') {
      return Promise.resolve({ playlist: IMPORTED, tracks: [track(10, 'First'), track(11, 'Second')] });
    }
    return addResponse();
  });
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

async function open(url = '/music/playlist/1') {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(
    <MemoryRouter initialEntries={[url]}>
      <Routes><Route path="/music/playlist/:id" element={<MusicPlaylist />} /></Routes>
    </MemoryRouter>,
  ));
}

const click = (element) => act(async () => element.click());
const dialog = () => host.querySelector('[role="dialog"]');
const target = (name) => [...dialog().querySelectorAll('li button')].find((b) => b.textContent.includes(name));

it('adds one song of an imported playlist to a playlist of your own', async () => {
  await open();
  await click(host.querySelector('[aria-label="Add Second to a playlist"]'));

  expect(target('Liked Songs')).toBeUndefined();
  expect(target('Chart hits')).toBeUndefined();
  await click(target('Road trip'));

  expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/2/library-tracks', { json: { track_ids: [11] } });
  expect(dialog().textContent).toContain('Added 1 song.');
});

it('adds every song and says how many were already there', async () => {
  await open();
  await click(host.querySelector('[data-tv-id="playlist-add-to"]'));
  await click(target('Road trip'));

  expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/2/library-tracks', { json: { track_ids: [10, 11] } });
  expect(dialog().textContent).toContain('Added 1 song (1 already here).');
});

it('adds only what the filter leaves', async () => {
  await open('/music/playlist/1?q=first');
  await click(host.querySelector('[data-tv-id="playlist-add-to"]'));
  await click(target('Road trip'));

  expect(apiJsonMock).toHaveBeenCalledWith('/music/playlists/2/library-tracks', { json: { track_ids: [10] } });
});

it('shows a failure and lets you try again', async () => {
  addResponse = () => Promise.reject(new Error('Server is busy.'));
  await open();
  await click(host.querySelector('[aria-label="Add First to a playlist"]'));
  await click(target('Road trip'));

  expect(dialog().textContent).toContain('Server is busy.');
  expect(target('Road trip').disabled).toBe(false);
});

it('points to the Music page when there is no playlist of your own', async () => {
  library = [IMPORTED];
  await open();
  await click(host.querySelector('[aria-label="Add First to a playlist"]'));

  expect(dialog().querySelector('a[href="/music"]')).not.toBeNull();
});
