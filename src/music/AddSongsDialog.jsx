import { useState } from 'react';
import { Check, Link2, Loader2, Plus, Search, X } from 'lucide-react';

import { musicApi } from './hooks';
import SearchResult from './SearchResult';
import Sheet from './Sheet';
import {
  YOUTUBE_LIMIT_DEFAULT,
  YOUTUBE_LIMIT_MAX,
  YOUTUBE_LIMIT_MIN,
  isGeneratedYoutubeLink,
  parseYoutubeLimit,
} from './youtubeLink';

function formatYoutubeSummary(addedCount, totalCount) {
  const already = Math.max(0, (totalCount ?? addedCount) - addedCount);
  const noun = addedCount === 1 ? 'song' : 'songs';
  return already > 0
    ? `Added ${addedCount} ${noun} (${already} already here).`
    : `Added ${addedCount} ${noun}.`;
}

export default function AddSongsDialog({ playlist, onClose, onAdded }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  // url -> 'adding' | 'added' | 'already'
  const [added, setAdded] = useState({});
  const [error, setError] = useState(null);
  const [ytLink, setYtLink] = useState('');
  const [ytLimit, setYtLimit] = useState(String(YOUTUBE_LIMIT_DEFAULT));
  const [ytBusy, setYtBusy] = useState(false);
  const [ytNotice, setYtNotice] = useState(null);
  const [ytError, setYtError] = useState(null);

  const ytGenerated = isGeneratedYoutubeLink(ytLink);

  const search = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      setResults((await musicApi.search(query.trim())).results);
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  };

  const add = async (result) => {
    setAdded((a) => ({ ...a, [result.url]: 'adding' }));
    setError(null);
    try {
      const { url, title, channel, duration_ms, thumbnail_url } = result;
      const response = await musicApi.addSong(playlist.id, { url, title, channel, duration_ms, thumbnail_url });
      setAdded((a) => ({ ...a, [result.url]: response.added ? 'added' : 'already' }));
      onAdded();
    } catch (err) {
      setAdded((a) => ({ ...a, [result.url]: undefined }));
      setError(err.message);
    }
  };

  const addYoutube = async (e) => {
    e.preventDefault();
    const trimmed = ytLink.trim();
    if (!trimmed) return;
    let limit;
    if (ytGenerated) {
      limit = parseYoutubeLimit(ytLimit);
      if (limit === null) {
        setYtError(`Choose between ${YOUTUBE_LIMIT_MIN} and ${YOUTUBE_LIMIT_MAX} songs.`);
        setYtNotice(null);
        return;
      }
    }
    setYtBusy(true);
    setYtError(null);
    setYtNotice(null);
    try {
      const response = await musicApi.addYoutubePlaylist(playlist.id, trimmed, limit);
      setYtNotice(formatYoutubeSummary(response.added ?? 0, response.total));
      setYtLink('');
      onAdded();
    } catch (err) {
      setYtError(err.message);
    } finally {
      setYtBusy(false);
    }
  };

  return (
    <Sheet label="Add songs" onClose={onClose} className="sm:max-w-2xl max-h-[90vh] flex flex-col">
      <div className="p-5 border-b border-crimson-900/40 flex items-start gap-4">
        <div className="min-w-0 flex-grow">
          <p className="text-[11px] font-black uppercase tracking-widest text-crimson-500">Add songs</p>
          <p className="text-crimson-50 font-bold truncate mt-1">{playlist.name}</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 text-crimson-400 hover:text-white"><X className="w-5 h-5" /></button>
      </div>

      <form onSubmit={search} className="p-4 flex gap-2 border-b border-crimson-900/30">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Artist and song..." autoFocus
          className="flex-grow min-w-0 px-4 py-2.5 bg-crimson-950/40 border border-crimson-900/60 rounded-xl text-sm text-crimson-50 placeholder-crimson-400 focus:outline-none focus:border-crimson-500" />
        <button type="submit" disabled={searching || !query.trim()} className="px-4 rounded-xl bg-crimson-900/60 hover:bg-crimson-800 text-crimson-200 disabled:opacity-40" aria-label="Search">
          <Search className="w-4 h-4" />
        </button>
      </form>

      <div className="overflow-y-auto flex-grow p-2 min-h-[8rem]">
        {error && <p className="px-3 py-2 text-xs font-bold text-amber-400">{error}</p>}
        {searching ? (
          <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 text-crimson-400 animate-spin" /></div>
        ) : results === null ? (
          <p className="py-12 text-center text-crimson-400 text-sm italic">Search for a song to add it here.</p>
        ) : results.length === 0 ? (
          <p className="py-12 text-center text-crimson-400 text-sm italic">Nothing found. Try other words.</p>
        ) : (
          <ul className="space-y-1">
            {results.map((r) => {
              const state = added[r.url];
              return (
                <SearchResult key={r.url} result={r} note={state === 'already' ? 'Already in this playlist.' : null}>
                  <button onClick={() => add(r)} disabled={!!state} aria-label={state ? 'Added' : 'Add to playlist'}
                    className={`p-2 rounded-lg text-white disabled:cursor-default ${state ? 'bg-crimson-900/60' : 'bg-crimson-600 hover:bg-crimson-500'}`}>
                    {state === 'adding' ? <Loader2 className="w-4 h-4 animate-spin" /> : state ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                </SearchResult>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={addYoutube} className="p-4 border-t border-crimson-900/40 space-y-2.5">
        <p className="text-[11px] font-black uppercase tracking-widest text-crimson-400">Or add a YouTube playlist</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-grow min-w-0">
            <Link2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-crimson-400" />
            <input
              value={ytLink}
              onChange={(e) => setYtLink(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=..."
              className="w-full pl-10 pr-3 py-2.5 bg-crimson-950/40 border border-crimson-900/60 rounded-xl text-sm text-crimson-50 placeholder-crimson-400 focus:outline-none focus:border-crimson-500"
            />
          </div>
          <button
            type="submit"
            disabled={ytBusy || !ytLink.trim()}
            className="px-4 py-2.5 rounded-xl bg-crimson-900/60 hover:bg-crimson-800 text-crimson-100 text-[11px] font-black uppercase tracking-widest disabled:opacity-40 flex items-center justify-center gap-2 flex-shrink-0"
          >
            {ytBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add its songs'}
          </button>
        </div>
        {ytGenerated && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2.5 text-xs font-bold text-crimson-300">
              <span>Songs to take</span>
              <input
                type="number"
                min={YOUTUBE_LIMIT_MIN}
                max={YOUTUBE_LIMIT_MAX}
                required
                value={ytLimit}
                onChange={(e) => setYtLimit(e.target.value)}
                className="w-20 px-2.5 py-1 bg-crimson-950/40 border border-crimson-900/60 rounded-lg text-crimson-50 text-sm tabular-nums focus:outline-none focus:border-crimson-500"
              />
            </label>
            <p className="text-[11px] text-crimson-400">
              YouTube generates this playlist, so pick how many songs to take.
            </p>
          </div>
        )}
        {ytNotice && <p className="text-xs font-bold text-crimson-300">{ytNotice}</p>}
        {ytError && <p className="text-xs font-bold text-amber-400">{ytError}</p>}
      </form>

      <div className="p-4 border-t border-crimson-900/40 flex items-center justify-between gap-3">
        <p className="text-[11px] text-crimson-400">Added songs download in the background.</p>
        <button onClick={onClose} className="px-5 py-2.5 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white text-[11px] font-black uppercase tracking-widest">
          Done
        </button>
      </div>
    </Sheet>
  );
}
