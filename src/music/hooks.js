// Downloads happen on the server's music worker, so while anything is queued the
// hooks poll to show tracks turning ready.
import { useCallback, useEffect, useState } from 'react';

import { apiJson as call, usePublicConfig } from '../api/client';
import { useProfile } from '../account/profile';
import { useLumiStatus } from '../lumi/hooks';

const POLL_MS = 8000;

const youtubeBody = (url, limit) => (limit == null ? { url } : { url, limit });

export const musicApi = {
  status: () => call('/music/status'),
  connectSpotify: (body) => call('/music/spotify/connect', { json: body }),
  disconnectSpotify: () => call('/music/spotify', { method: 'DELETE' }),
  spotifyPlaylists: () => call('/music/spotify/playlists'),
  playlists: () => call('/music/playlists'),
  allTitles: () => call('/music/all-titles'),
  importPlaylist: (source, playlist) => call('/music/playlists', { json: { source, playlist } }),
  importYoutubePlaylist: (url, limit) => call('/music/playlists/youtube', { json: youtubeBody(url, limit) }),
  importCsv: (name, csv) => call('/music/playlists/csv', { json: { name, csv } }),
  createPlaylist: (name) => call('/music/playlists/local', { json: { name } }),
  addSong: (playlistId, result) => call(`/music/playlists/${playlistId}/tracks`, { json: result }),
  addLibrarySongs: (playlistId, trackIds) =>
    call(`/music/playlists/${playlistId}/library-tracks`, { json: { track_ids: trackIds } }),
  addYoutubePlaylist: (playlistId, url, limit) =>
    call(`/music/playlists/${playlistId}/youtube`, { json: youtubeBody(url, limit) }),
  removeSong: (playlistId, trackId) =>
    call(`/music/playlists/${playlistId}/tracks/${trackId}`, { method: 'DELETE' }),
  playlist: (id) => call(`/music/playlists/${id}`),
  setSync: (id, syncEnabled) =>
    call(`/music/playlists/${id}`, { method: 'PATCH', json: { sync_enabled: syncEnabled } }),
  sync: (id) => call(`/music/playlists/${id}/sync`, { method: 'POST' }),
  deletePlaylist: (id) => call(`/music/playlists/${id}`, { method: 'DELETE' }),
  clonePlaylist: (id, name) => call(`/music/playlists/${id}/clone`, { json: { name } }),
  setCover: (id, blob) => call(`/music/playlists/${id}/cover`, {
    method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob,
  }),
  removeCover: (id) => call(`/music/playlists/${id}/cover`, { method: 'DELETE' }),
  candidates: (trackId) => call(`/music/tracks/${trackId}/candidates`),
  chooseMatch: (trackId, url) => call(`/music/tracks/${trackId}/match`, { json: { url } }),
  retry: (trackId) => call(`/music/tracks/${trackId}/retry`, { method: 'POST' }),
  search: (q) => call(`/music/search?${new URLSearchParams({ q })}`),
  share: (trackId) => call(`/music/tracks/${trackId}/share`, { method: 'POST' }),
  shared: (token) => call(`/music/shared/${encodeURIComponent(token)}`),
};

const BUSY = ['pending', 'working'];

// `load` and `isBusy` must be module-level functions: the data is keyed by `key`
// alone.
function usePolled(key, load, isBusy) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => load(key).then(
    (next) => { setData(next); setError(null); return next; },
    (err) => { setError(err); return null; },
  ).finally(() => setLoading(false)), [key, load]);

  useEffect(() => { reload(); }, [reload]);

  const busy = data ? isBusy(data) : false;
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [busy, reload]);

  return { data, error, loading, reload };
}

const loadStatus = () => musicApi.status();
const statusBusy = (s) => BUSY.some((k) => s.counts?.[k] > 0);

const loadPlaylists = () => musicApi.playlists().then((d) => d.playlists);
const playlistsBusy = (list) => list.some(
  (p) => p.ready_count + p.review_count + p.problem_count < p.track_count + p.removed_count,
);

const loadPlaylist = (id) => musicApi.playlist(id);
const loadAllTitles = () => musicApi.allTitles();
const tracksBusy = (d) => d.tracks.some((t) => BUSY.includes(t.status));

// Music needs both the server's library and this account's grant.
export function useMusicAccess() {
  const { music_enabled: server } = usePublicConfig();
  const profile = useProfile();
  return !!server && !!profile?.music_enabled;
}

// Lumi's DJ spends her tokens and plays the member's music, so it needs both grants.
export function useDjAccess() {
  const music = useMusicAccess();
  const lumi = useLumiStatus();
  return music && !!lumi?.available;
}

export function useMusicStatus() {
  return usePolled('status', loadStatus, statusBusy);
}

export function useMusicPlaylists() {
  const state = usePolled('playlists', loadPlaylists, playlistsBusy);
  return { ...state, playlists: state.data || [] };
}

export function useMusicPlaylist(id) {
  const state = usePolled(id, loadPlaylist, tracksBusy);
  return { ...state, playlist: state.data?.playlist, tracks: state.data?.tracks || [] };
}

export function useMusicAllTitles() {
  const state = usePolled('all-titles', loadAllTitles, tracksBusy);
  return { ...state, tracks: state.data?.tracks || [], total: state.data?.total ?? 0 };
}
