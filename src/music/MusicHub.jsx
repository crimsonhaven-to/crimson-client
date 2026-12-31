// Deny by default like Lumi, so a member without the grant sees why instead of an
// empty page.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, CircleAlert, Music, Play, Plus, WifiOff } from 'lucide-react';

import { HubShell } from '../browse/hubKit';
import { dedupeSavedTracks, formatAllTitlesSubtitle, formatTitleCount } from './allTitles';
import { useMusicPlaylists, useMusicStatus } from './hooks';
import { Cover } from './Cover';
import DeviceCard from './DeviceCard';
import DjCard from './DjCard';
import { isDownloaded, savedPlaylist, useDownloads } from './downloads';
import ImportPanel from './ImportPanel';
import NewPlaylistDialog from './NewPlaylistDialog';
import SpotifyCard from './SpotifyCard';

function Blocked({ error }) {
  const message = error.status === 403
    ? 'Music has not been switched on for your account yet. Ask the operator to grant it.'
    : error.status === 503
      ? 'Music is not set up on this server.'
      : error.message;
  return (
    <div className="max-w-xl mx-auto py-32 px-6 text-center space-y-4">
      <Music className="w-10 h-10 text-crimson-400 mx-auto" />
      <p className="text-crimson-300 font-bold">{message}</p>
    </div>
  );
}

function Notice({ children }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs font-bold text-amber-200/90">
      <CircleAlert className="w-4 h-4 flex-shrink-0 mt-0.5" /> <span>{children}</span>
    </div>
  );
}

function AllTitlesTile({ total, ready, subtitle }) {
  return (
    <Link to="/music/all-titles" data-tv-id="music-all-titles" className="group space-y-3">
      <div className="relative">
        <div className="w-full aspect-square rounded-2xl shadow-xl border border-crimson-700/50 bg-gradient-to-br from-crimson-900/80 via-crimson-950 to-crimson-950 flex flex-col items-center justify-center gap-2.5 group-hover:scale-[1.02] group-hover:border-crimson-500/70 transition-all">
          <span className="w-14 h-14 rounded-2xl bg-crimson-600/20 border border-crimson-500/40 text-crimson-300 flex items-center justify-center">
            <Music className="w-7 h-7" />
          </span>
          <span className="text-[11px] font-black uppercase tracking-widest text-crimson-300 tabular-nums">
            {formatTitleCount(total)}
          </span>
        </div>
        <span className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-crimson-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
          <Play className="w-5 h-5 translate-x-px" fill="currentColor" />
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-crimson-50 truncate group-hover:text-crimson-300">All titles</p>
        <p className="text-[11px] text-crimson-400 truncate">
          {subtitle ?? formatAllTitlesSubtitle(ready, total)}
        </p>
      </div>
    </Link>
  );
}

function PlaylistTile({ playlist, downloaded }) {
  const total = playlist.track_count + playlist.removed_count;
  const pending = total - playlist.ready_count - playlist.review_count - playlist.problem_count;
  return (
    <Link to={`/music/playlist/${playlist.id}`} data-tv-id={`music-playlist-${playlist.id}`} className="group space-y-3">
      <div className="relative">
        <Cover src={playlist.cover_url} className="w-full aspect-square rounded-2xl shadow-xl group-hover:scale-[1.02] transition-transform" />
        <span className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-crimson-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
          <Play className="w-5 h-5 translate-x-px" fill="currentColor" />
        </span>
        {downloaded && (
          <span title="Downloaded to this device" className="absolute top-3 right-3 w-7 h-7 rounded-full bg-crimson-950/80 text-emerald-300 flex items-center justify-center">
            <ArrowDownToLine className="w-4 h-4" />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-crimson-50 truncate group-hover:text-crimson-300">{playlist.name}</p>
        <p className="text-[11px] text-crimson-400 truncate">
          {playlist.ready_count} / {total} ready
          {pending > 0 && ` · ${pending} queued`}
          {playlist.review_count > 0 && <span className="text-amber-400"> · {playlist.review_count} to pick</span>}
        </p>
      </div>
    </Link>
  );
}

function NewPlaylistTile({ onClick }) {
  return (
    <button onClick={onClick} data-tv-id="music-new-playlist" className="group space-y-3 text-left">
      <span className="w-full aspect-square rounded-2xl border-2 border-dashed border-crimson-900/60 group-hover:border-crimson-500 bg-crimson-950/30 flex items-center justify-center transition-colors">
        <span className="w-12 h-12 rounded-full bg-crimson-600 group-hover:bg-crimson-500 text-white flex items-center justify-center shadow-lg">
          <Plus className="w-6 h-6" />
        </span>
      </span>
      <span className="block min-w-0">
        <span className="block text-sm font-bold text-crimson-50 group-hover:text-crimson-300">New playlist</span>
        <span className="block text-[11px] text-crimson-400 truncate">Your own, filled by search</span>
      </span>
    </button>
  );
}

function OfflineHub({ downloads }) {
  const saved = Object.keys(downloads.saved).map((id) => savedPlaylist(id, downloads));
  const offlineTracks = dedupeSavedTracks(downloads.saved);
  const storedCount = offlineTracks.filter((t) => downloads.stored.has(t.id)).length;
  return (
    <HubShell title="Your" accent="Music" icon={<Music className="w-4 h-4" />} subtitle="Offline: playing from this device">
      <Notice>
        <span className="inline-flex items-center gap-2"><WifiOff className="w-4 h-4" /> No connection to the server. Your downloads still play.</span>
      </Notice>
      {saved.length === 0 ? (
        <p className="text-crimson-500 text-sm">Nothing is downloaded to this device yet. Once you are back online, open a playlist and press Download.</p>
      ) : (
        <div data-tv-row="music-offline-tiles" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
          <AllTitlesTile
            total={offlineTracks.length}
            ready={storedCount}
            subtitle={`${storedCount} songs on this device`}
          />
          {saved.map(({ playlist, tracks }) => (
            <Link key={playlist.id} to={`/music/playlist/${playlist.id}`} data-tv-id={`music-playlist-${playlist.id}`} className="group space-y-3">
              <Cover src={playlist.cover_url} className="w-full aspect-square rounded-2xl shadow-xl group-hover:scale-[1.02] transition-transform" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-crimson-50 truncate group-hover:text-crimson-300">{playlist.name}</p>
                <p className="text-[11px] text-crimson-400 truncate">
                  {tracks.filter((t) => downloads.stored.has(t.id)).length} songs on this device
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </HubShell>
  );
}

export default function MusicHub() {
  const status = useMusicStatus();
  const { playlists, reload } = useMusicPlaylists();
  const downloads = useDownloads();
  const [creating, setCreating] = useState(false);

  if (status.loading) {
    return <div className="py-32 text-center text-crimson-400 animate-pulse text-[11px] font-black uppercase tracking-[0.2em]">Tuning the strings...</div>;
  }
  // A request that never reached the server has no status: that is being offline.
  if (status.error && !status.error.status) return <OfflineHub downloads={downloads} />;
  if (status.error) return <Blocked error={status.error} />;

  const s = status.data;
  const counts = s.counts || {};
  const refresh = () => { status.reload(); reload(); };
  const subtitle = [
    `${counts.ready || 0} songs on the share`,
    (counts.pending || 0) + (counts.working || 0) > 0 && `${(counts.pending || 0) + (counts.working || 0)} queued`,
    counts.review > 0 && `${counts.review} waiting for you`,
    s.cdn && `${counts.mirrored || 0} backed up`,
  ].filter(Boolean).join(' · ');

  return (
    <HubShell title="Your" accent="Music" icon={<Music className="w-4 h-4" />} subtitle={subtitle}>
      <div className="space-y-4">
        {!s.provider && <Notice>This server can import playlists but has no download source, so nothing downloads yet.</Notice>}
        {s.provider && !s.share_ready && <Notice>The music share is not reachable right now. Downloads resume once it is back.</Notice>}
      </div>

      <DjCard />

      <div data-tv-row="music-tiles" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
        <AllTitlesTile
          total={counts.active ?? (counts.ready || 0)}
          ready={counts.active_ready ?? (counts.ready || 0)}
          subtitle={formatAllTitlesSubtitle(
            counts.active_ready ?? (counts.ready || 0),
            counts.active ?? (counts.ready || 0),
            playlists.length,
          )}
        />
        <NewPlaylistTile onClick={() => setCreating(true)} />
        {playlists.map((p) => <PlaylistTile key={p.id} playlist={p} downloaded={isDownloaded(p.id, downloads)} />)}
      </div>

      <div data-tv-row="music-settings" className="grid lg:grid-cols-2 gap-6 items-start">
        <SpotifyCard status={s} onChanged={refresh} />
        <ImportPanel connected={s.spotify.connected} />
        <DeviceCard />
      </div>

      {creating && <NewPlaylistDialog onClose={() => setCreating(false)} />}
    </HubShell>
  );
}
