// Imported playlists follow their source, so only the member's own can take songs.
import { useState } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';

import { addedSummary } from './addedSummary';
import { Cover } from './Cover';
import { musicApi, useMusicPlaylists } from './hooks';
import Sheet from './Sheet';

export default function AddToPlaylistDialog({ tracks, fromId, onClose }) {
  const { playlists, loading, error: loadError } = useMusicPlaylists();
  const [addingTo, setAddingTo] = useState(null);
  // playlist id -> what the server added
  const [summaries, setSummaries] = useState({});
  const [error, setError] = useState(null);

  const targets = playlists.filter((p) => p.source === 'local' && p.id !== fromId);

  const add = async (playlist) => {
    setAddingTo(playlist.id);
    setError(null);
    try {
      const { added } = await musicApi.addLibrarySongs(playlist.id, tracks.map((t) => t.id));
      setSummaries((s) => ({ ...s, [playlist.id]: addedSummary(added, tracks.length) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingTo(null);
    }
  };

  return (
    <Sheet label="Add to playlist" onClose={onClose} className="sm:max-w-md max-h-[80vh] flex flex-col">
      <div className="p-5 border-b border-crimson-900/40 flex items-start gap-4">
        <div className="min-w-0 flex-grow">
          <p className="text-[11px] font-black uppercase tracking-widest text-crimson-500">Add to playlist</p>
          <p className="text-crimson-50 font-bold truncate mt-1">
            {tracks.length === 1 ? tracks[0].title : `${tracks.length} songs`}
          </p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 text-crimson-400 hover:text-white"><X className="w-5 h-5" /></button>
      </div>

      <div className="overflow-y-auto flex-grow p-2 min-h-[8rem]">
        {(error || loadError) && <p className="px-3 py-2 text-xs font-bold text-amber-400">{error || loadError.message}</p>}
        {loading && <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 text-crimson-400 animate-spin" /></div>}
        {!loading && !loadError && targets.length === 0 && (
          <p className="py-12 px-4 text-center text-crimson-400 text-sm">
            You have no other playlist of your own yet. <Link to="/music" className="font-bold text-crimson-300 hover:text-white underline">Create one on the Music page.</Link>
          </p>
        )}
        <ul className="space-y-1">
          {targets.map((playlist) => {
            const summary = summaries[playlist.id];
            const Icon = addingTo === playlist.id ? Loader2 : summary ? Check : Plus;
            return (
              <li key={playlist.id}>
                <button onClick={() => add(playlist)} disabled={addingTo !== null || !!summary}
                  className="w-full flex items-center gap-3 p-2 rounded-xl text-left enabled:hover:bg-crimson-900/20 disabled:cursor-default">
                  <Cover src={playlist.cover_url} className="w-12 h-12 rounded-md flex-shrink-0" />
                  <span className="min-w-0 flex-grow">
                    <span className="block text-sm font-bold text-crimson-100 truncate">{playlist.name}</span>
                    <span className="block text-xs text-crimson-400 truncate">
                      {summary || `${playlist.track_count} ${playlist.track_count === 1 ? 'song' : 'songs'}`}
                    </span>
                  </span>
                  <Icon className={`w-4 h-4 mr-2 flex-shrink-0 text-crimson-300 ${addingTo === playlist.id ? 'animate-spin' : ''}`} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Sheet>
  );
}
