// Everyone on the instance who can be messaged, by handle and chosen name.
// Tapping someone opens the private chat with them.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Search, Users } from 'lucide-react';

import Dialog from '../library/Dialog';
import { messagesApi } from './api';

const PAGE = 50;
// Long enough that typing a handle sends one search, not one per letter.
const SEARCH_DELAY_MS = 250;

export default function DirectoryDialog({ onClose, onOpened }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState(null);
  const search = query.trim();

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      messagesApi.directory({ q: search, limit: PAGE }).then(
        (res) => { if (live) { setPage({ ...res, search }); setError(null); } },
        (err) => { if (live) setError(err.message); },
      );
    }, search ? SEARCH_DELAY_MS : 0);
    return () => { live = false; clearTimeout(timer); };
  }, [search]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const res = await messagesApi.directory({ q: search, limit: PAGE, offset: page.members.length });
      // A page that arrives after the search changed belongs to the old search.
      setPage((prev) => (prev.search === search
        ? { ...prev, total: res.total, members: [...prev.members, ...res.members] }
        : prev));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const open = async (member) => {
    setOpening(member.handle);
    setError(null);
    try {
      const room = await messagesApi.openDirect(member.handle);
      onOpened();
      onClose();
      navigate(`/messages/${room.id}`);
    } catch (err) {
      setError(err.message);
      setOpening(null);
    }
  };

  return (
    <Dialog icon={Users} title="Members" subtitle={page && `${page.total} on this haven`} onClose={onClose}>
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-crimson-400" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search members"
          aria-label="Search members" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40}
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-crimson-950/50 border border-crimson-900/60 text-crimson-50 placeholder-crimson-400 text-base sm:text-sm font-bold focus:outline-none focus:border-crimson-500/60" />
      </div>

      {error && <p className="text-xs font-bold text-amber-400">{error}</p>}

      {!page ? (
        <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 text-crimson-500 animate-spin" /></div>
      ) : page.members.length === 0 ? (
        <p className="py-10 text-center text-sm text-crimson-400">Nobody matches “{search}”.</p>
      ) : (
        <ul className="max-h-[min(24rem,50dvh)] overflow-y-auto overscroll-contain -mx-2 space-y-1">
          {page.members.map((m) => (
            <li key={m.handle}>
              <button onClick={() => open(m)} disabled={m.you || opening !== null}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors enabled:hover:bg-crimson-900/30 disabled:cursor-default">
                <span className="w-9 h-9 flex-shrink-0 rounded-full bg-crimson-900/60 flex items-center justify-center text-crimson-200 font-black uppercase">
                  {(m.username || m.handle).slice(0, 1)}
                </span>
                <span className="min-w-0 flex-grow">
                  <span className="block truncate text-sm font-bold text-crimson-100">
                    {m.username || `@${m.handle}`}{m.you && ' (you)'}
                  </span>
                  {m.username && <span className="block truncate text-xs text-crimson-400">@{m.handle}</span>}
                </span>
                {opening === m.handle && <Loader2 className="w-4 h-4 flex-shrink-0 text-crimson-500 animate-spin" />}
              </button>
            </li>
          ))}
          {page.members.length < page.total && (
            <li className="flex justify-center pt-2">
              <button onClick={loadMore} disabled={loadingMore}
                className="text-[11px] font-black uppercase tracking-widest text-crimson-500 hover:text-crimson-300 disabled:opacity-50">
                {loadingMore ? 'Loading…' : 'More members'}
              </button>
            </li>
          )}
        </ul>
      )}
    </Dialog>
  );
}
