import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Play, Star, ChevronRight, ChevronDown, Filter, Hash, SlidersHorizontal, Tag, AlertTriangle } from 'lucide-react';
import { useTitle } from '../useTitle';
// Pure helpers live in hubHelpers.js because React Fast Refresh needs component-only modules.
import { kindStyle, applyBrowse, tvItemId } from './hubHelpers';

export const Chip = ({ active, onClick, children, small = false }) => (
  <button
    onClick={onClick}
    aria-pressed={active}
    className={`shrink-0 font-display uppercase tracking-wider border transition-colors ${
      small ? 'px-3 py-2 text-xs' : 'px-5 py-2 text-[11px] sm:text-xs'
    } ${
      active
        ? 'bg-crimson-600 border-crimson-500 text-white'
        : 'bg-crimson-950/40 border-[var(--edge)] text-crimson-200 hover:border-crimson-500 hover:bg-crimson-500/15'
    }`}
  >
    {children}
  </button>
);

export const SectionHeader = ({ title, count, icon }) => (
  <div className="flex items-center gap-6">
    <h3 className="slashes display-heading text-xl sm:text-2xl text-crimson-50 flex items-center gap-3">
      {icon}{title}
    </h3>
    <div className="h-px bg-[var(--edge)] flex-grow" />
    <span className="text-[11px] font-black text-crimson-400 uppercase tracking-[0.2em] whitespace-nowrap">{count}</span>
  </div>
);

export const ArchiveSpinner = ({ label = 'Accessing Royal Archives...' }) => (
  <div className="w-full py-20 flex flex-col items-center justify-center space-y-4">
    <div className="w-12 h-12 border-4 border-crimson-500 border-t-transparent rounded-full animate-spin" />
    <p className="text-crimson-400 font-bold animate-pulse tracking-widest uppercase text-sm">{label}</p>
  </div>
);

export const ArchiveError = ({ error }) => (
  <div className="max-w-2xl w-full mx-auto py-20 text-center space-y-6">
    <div className="bg-crimson-900/20 border border-crimson-500/50 p-8 rounded-2xl">
      <Hash className="w-12 h-12 text-crimson-500 mx-auto mb-4" />
      <h2 className="text-2xl font-black text-crimson-50 uppercase">Archive Link Severed</h2>
      <p className="text-crimson-100 mt-2">Could not load this page. Check your connection and try again.</p>
      <p className="text-crimson-400 text-xs mt-2 break-words">{error}</p>
      <button onClick={() => window.location.reload()} className="mt-6 px-6 py-2 bg-crimson-600 hover:bg-crimson-500 text-white font-bold rounded-xl transition-all">
        Try again
      </button>
    </div>
  </div>
);

export const FallbackBanner = ({ children }) => (
  <div className="flex items-center gap-4 px-5 py-4 rounded-2xl bg-crimson-500/[0.07] border border-crimson-500/25 shadow-lg backdrop-blur-sm">
    <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-crimson-500/15 border border-crimson-500/30 text-crimson-400 shrink-0">
      <AlertTriangle className="w-4 h-4" />
    </span>
    <span className="text-[11px] sm:text-xs text-crimson-100/70 font-medium leading-snug">{children}</span>
  </div>
);

export const EmptyState = ({
  label = 'No manifestation matches your search ritual',
  hint = 'Nothing matches. Try a shorter search or clear the filters.',
}) => (
  <div className="py-32 text-center space-y-6">
    <div className="w-16 h-16 border-2 border-dashed border-crimson-900/40 rounded-full mx-auto flex items-center justify-center opacity-40">
      <Search className="w-8 h-8 text-crimson-900" />
    </div>
    <div className="space-y-2">
      <p className="text-crimson-400 font-black uppercase tracking-[0.2em] text-sm">{label}</p>
      <p className="text-crimson-100 text-sm">{hint}</p>
    </div>
  </div>
);

// `poster` is used as-is (absolute URLs); pass a posterSrc()-resolved value for relative local art.
export function PosterCard({ item, onSelect, showKind = true, defaultFocus = false }) {
  const rating = typeof item.vote_average === 'number' && item.vote_average > 0
    ? item.vote_average.toFixed(1) : null;
  return (
    <button
      onClick={() => onSelect(item)}
      data-tv-id={tvItemId(item) ?? undefined}
      data-tv-default={defaultFocus ? '' : undefined}
      className="poster group text-left flex flex-col gap-2.5 w-full min-w-0"
    >
      <div className="poster-art relative w-full aspect-[2/3] overflow-hidden bg-crimson-900/20 border border-[var(--edge)] transition-colors group-hover:border-crimson-500">
        {item.poster ? (
          <img
            src={item.poster}
            alt={`${item.title} poster`}
            loading="lazy"
            className="w-full h-full object-cover transform-gpu transition-transform duration-700 group-hover:scale-110"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 px-2 text-center">
            No Sigil
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent via-35% to-transparent"></div>

        {showKind && item.kind && (
          <span className={`absolute top-2 left-2 text-[11px] font-black uppercase tracking-[0.18em] px-2 py-0.5 rounded-md border backdrop-blur-sm ${kindStyle(item.kind).badge}`}>
            {kindStyle(item.kind).label}
          </span>
        )}

        {rating && (
          <span className="absolute bottom-2 right-2 flex items-center gap-1 text-[11px] font-black px-1.5 py-0.5 bg-black/70 text-white">
            <Star className="w-2.5 h-2.5 fill-crimson-400 text-crimson-400" /> {rating}
          </span>
        )}

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-crimson-950/20 backdrop-blur-[1px]">
          <div className="p-3 bg-crimson-500 shadow-2xl transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
            <Play className="w-5 h-5 fill-white text-white" />
          </div>
        </div>

        {(item.episodeLabel || item.year) && (
          <span className="absolute bottom-2 left-2.5 text-xs font-mono text-white tracking-wide">
            {item.episodeLabel || item.year}
          </span>
        )}
        {typeof item.progress === 'number' && item.progress > 0 && (
          <span className="absolute bottom-0 left-0 right-0 h-1 bg-crimson-950/80">
            <span className="block h-full bg-crimson-500" style={{ width: `${item.progress}%` }} />
          </span>
        )}
      </div>
      <h4 className="text-xs sm:text-sm font-bold text-crimson-50 line-clamp-2 group-hover:text-crimson-400 transition-colors tracking-tight leading-snug px-0.5">
        {item.title}
      </h4>
    </button>
  );
}

// Inside a single-kind hub the per-tile kind badge is redundant noise, so it's off by default.
export function PosterGrid({ items, onSelect, showKind = false }) {
  return (
    <div data-tv-row="cards" className="grid grid-cols-2 min-[380px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-5">
      {items.map((item, i) => (
        <PosterCard
          key={`${item.kind}-${item.tmdb_id ?? item.anilist_id ?? item.id}-${i}`}
          item={item}
          onSelect={onSelect}
          showKind={showKind}
          defaultFocus={i === 0}
        />
      ))}
    </div>
  );
}

// `options`: [{ value, label, count? }]. `all` prepends an "All" chip that clears the filter.
export function ChipRow({ icon, label, options, value, onChange, all = true, allLabel = 'All' }) {
  if (!options || options.length === 0) return null;
  return (
    <div data-tv-row="chips" className="flex sm:flex-wrap items-center gap-2 overflow-x-auto py-1 px-1 [scrollbar-width:thin]">
      {label && (
        <span className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 mr-2 flex items-center gap-1.5">
          {icon || <Filter className="w-3.5 h-3.5" />} {label}
        </span>
      )}
      {all && (
        <Chip small active={!value} onClick={() => onChange(null)}>{allLabel}</Chip>
      )}
      {options.map((o) => (
        <Chip
          key={o.value}
          small
          active={value === o.value}
          onClick={() => onChange(value === o.value ? null : o.value)}
        >
          {o.label}
          {typeof o.count === 'number' && <span className="opacity-40 ml-1 font-mono text-[11px]">({o.count})</span>}
        </Chip>
      ))}
    </div>
  );
}

export function HubHeading({ title, accent, icon, subtitle }) {
  return (
    <div className="space-y-3">
      <h1 className="display-heading text-4xl sm:text-6xl text-crimson-50">
        {title} <span className="text-crimson-500">{accent}</span>
      </h1>
      {subtitle && (
        <p className="text-crimson-400 font-black tracking-[0.2em] flex items-center gap-2 text-xs uppercase">
          {icon} {subtitle}
        </p>
      )}
    </div>
  );
}

export function HubShell({
  title, accent, icon, subtitle,
  search, onSearch, searchPlaceholder = 'Search...',
  right, children,
}) {
  return (
    <div className="max-w-7xl w-full mx-auto md:px-6 py-8 sm:py-12 space-y-7">
      <div className="space-y-6 border-b border-[var(--edge)] pb-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <HubHeading title={title} accent={accent} icon={icon} subtitle={subtitle} />

          {onSearch && (
            <div className="relative group max-w-lg w-full">
              <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none z-10">
                <Search className="w-5 h-5 text-crimson-500 opacity-50 group-focus-within:opacity-100 transition-opacity" />
              </div>
              <input
                type="text"
                placeholder={searchPlaceholder}
                aria-label="Search this hub"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                className="w-full bg-[var(--canvas)] border border-[var(--edge)] py-4 pl-14 pr-6 text-crimson-50 placeholder:text-[var(--muted)] focus:outline-none focus:border-crimson-500 focus:shadow-[0_0_30px_rgba(255,0,60,0.1)] transition-all font-bold tracking-wide backdrop-blur-md text-base"
              />
            </div>
          )}
        </div>

        {right}
      </div>

      {children}
    </div>
  );
}

// For a live, paginated AniList catalogue. No free-text search: the corpus is partial
// and live, and the home search covers that.
export function PaginatedBrowseHub({
  useData, title, accent, icon, unit = 'shown', routeFor,
  sortOptions, defaultSort = 'trending', subtitle,
  emptyLabel, loadingLabel = 'Summoning…', moreLabel = 'Reveal More',
  extraControls, onUnavailable, errorAction, fallbackNotice,
}) {
  const navigate = useNavigate();
  const [genre, setGenre] = useState(null);
  const [sort, setSort] = useState(defaultSort);
  useTitle(accent);

  const { items, genres, total, hasNext, loading, loadingMore, error, loadMore, fallback } =
    useData({ genre, sort });

  // Fires on the first-page error only, not on a failed "load more" of an already-shown page.
  useEffect(() => {
    if (error && items.length === 0 && onUnavailable) onUnavailable();
  }, [error, items.length, onUnavailable]);

  const genreOptions = (genres || []).map((g) => ({ value: g.genre, label: g.genre, count: g.count }));
  const resolvedSubtitle = loading
    ? loadingLabel
    : (subtitle != null ? subtitle : (total ? `${total.toLocaleString()} in the archive` : null));

  const controls = (
    <div className="space-y-4">
      {extraControls}
      <ChipRow
        icon={<SlidersHorizontal className="w-3.5 h-3.5" />} label="Sort"
        options={sortOptions} value={sort} onChange={(v) => setSort(v || defaultSort)} all={false}
      />
      {genreOptions.length > 0 && (
        <div className="pt-2">
          <ChipRow icon={<Tag className="w-3.5 h-3.5" />} label="Genre" options={genreOptions} value={genre} onChange={setGenre} />
        </div>
      )}
    </div>
  );

  return (
    <HubShell title={title} accent={accent} icon={icon} subtitle={resolvedSubtitle} right={controls}>
      {loading ? (
        <ArchiveSpinner label={loadingLabel} />
      ) : error && items.length === 0 ? (
        // Only take over the surface when the FIRST page failed; a failed "load
        // more" keeps the already-shown grid (the button re-enables to retry).
        <div className="space-y-6">
          <ArchiveError error={error} />
          {errorAction && <div className="flex justify-center">{errorAction}</div>}
        </div>
      ) : items.length === 0 ? (
        <EmptyState label={emptyLabel} />
      ) : (
        <div className="space-y-8 pb-24">
          {fallback && fallbackNotice}
          <SectionHeader title={accent} count={`${items.length} ${unit}`} />
          <PosterGrid items={items} onSelect={(it) => navigate(routeFor(it))} />
          {hasNext && (
            <div className="flex justify-center pt-6">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-8 py-3 rounded-2xl bg-crimson-600 hover:bg-crimson-500 disabled:bg-crimson-900 text-white font-black uppercase tracking-widest text-[11px] sm:text-xs transition-all shadow-[0_5px_15px_rgba(255,0,60,0.3)]"
              >
                {loadingMore ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Unsealing…</>
                ) : (
                  <>{moreLabel} <ChevronDown className="w-4 h-4" /></>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </HubShell>
  );
}

// `options`: [{ value, label, icon }].
export function ViewToggle({ options, value, onChange }) {
  return (
    <div data-tv-row="view-toggle" className="inline-flex items-center gap-1.5 p-1 border border-[var(--edge)]">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`px-4 py-2 text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 ${
            value === o.value ? 'bg-crimson-600 text-white' : 'text-crimson-400 hover:text-crimson-200'
          }`}
        >
          {o.icon} {o.label}
        </button>
      ))}
    </div>
  );
}

export const SeeAll = ({ children }) => (
  <span className="inline-flex whitespace-nowrap items-center gap-1.5 text-xs font-display uppercase tracking-wider text-crimson-400 hover:text-crimson-200 transition-colors shrink-0">
    {children}
    <ChevronRight className="w-4 h-4" />
  </span>
);

export function PosterBrowseHub({
  useData, title, accent, icon, unit, routeFor,
  sortOptions, defaultSort = 'popular', searchPlaceholder = 'Search titles...',
  pageSize = 50,
}) {
  const { items, genres, total, loading, error } = useData();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [genre, setGenre] = useState(null);
  const [sort, setSort] = useState(defaultSort);
  // Rendering thousands of poster tiles at once is the real jank, so only a window
  // of `visible` tiles is mounted.
  const [visible, setVisible] = useState(pageSize);
  useTitle(title);

  const filtered = useMemo(
    () => applyBrowse(items, { searchTerm, genre, sort }),
    [items, searchTerm, genre, sort],
  );
  // Adjusting state during render (not in an effect) avoids an extra render pass.
  const filterSig = `${searchTerm}\u0000${genre}\u0000${sort}\u0000${pageSize}`;
  const [prevSig, setPrevSig] = useState(filterSig);
  if (filterSig !== prevSig) {
    setPrevSig(filterSig);
    setVisible(pageSize);
  }

  const shown = filtered.slice(0, visible);
  const hasMore = filtered.length > shown.length;

  const genreOptions = (genres || []).map((g) => ({ value: g.genre, label: g.genre, count: g.count }));
  const subtitle = loading
    ? 'Consulting the archives…'
    : `Browsing ${total} ${unit}`;

  const controls = (
    <div className="space-y-6">
      <ChipRow
        icon={<SlidersHorizontal className="w-3.5 h-3.5" />} label="Sort"
        options={sortOptions} value={sort} onChange={(v) => setSort(v || defaultSort)} all={false}
      />
      {genreOptions.length > 0 && (
        <div className="pt-2">
          <ChipRow icon={<Tag className="w-3.5 h-3.5" />} label="Genre" options={genreOptions} value={genre} onChange={setGenre} />
        </div>
      )}
    </div>
  );

  return (
    <HubShell
      title={title} accent={accent} icon={icon} subtitle={subtitle}
      search={searchTerm} onSearch={setSearchTerm} searchPlaceholder={searchPlaceholder}
      right={controls}
    >
      {loading ? (
        <ArchiveSpinner />
      ) : error ? (
        <ArchiveError error={error} />
      ) : filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-8 pb-24">
          <SectionHeader title={accent} count={`${shown.length} of ${filtered.length} ${unit}`} />
          <PosterGrid items={shown} onSelect={(it) => navigate(routeFor(it))} />
          {hasMore && (
            <div className="flex justify-center pt-6">
              <button
                onClick={() => setVisible((v) => v + pageSize)}
                className="inline-flex items-center gap-2 px-8 py-3 rounded-2xl bg-crimson-600 hover:bg-crimson-500 text-white font-black uppercase tracking-widest text-[11px] sm:text-xs transition-all shadow-[0_5px_15px_rgba(255,0,60,0.3)]"
              >
                Reveal More <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </HubShell>
  );
}
