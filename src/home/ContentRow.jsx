import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PosterCard } from '../browse/hubKit';

export default function ContentRow({ icon, title, accent, subtitle, items, loading, onSelect, cta }) {
  const track = useRef(null);
  if (!loading && !items?.length) return null;

  function scroll(direction) {
    const row = track.current;
    row.scrollBy({
      left: direction * row.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <section className="mt-8 sm:mt-12">
      <div className="flex items-center gap-2 sm:gap-5 mb-4 sm:mb-6">
        <div className="min-w-0">
          <h2 className="display-heading text-[clamp(1rem,5vw,1.25rem)] sm:text-3xl text-crimson-50 flex items-center gap-2 sm:gap-3">
            <span className="text-crimson-500 shrink-0">{icon}</span>
            <span className="truncate">{title} <span className="text-crimson-500">{accent}</span></span>
          </h2>
          {subtitle && <p className="mt-2 text-sm text-[var(--muted)] truncate">{subtitle}</p>}
        </div>
        <div className="flex-1 h-px bg-[var(--edge)]" />
        {cta}
        {!loading && items.length > 4 && (
          <div className={`hidden md:flex gap-1 ${items.length <= 6 ? 'lg:hidden' : ''}`}>
            <button className="row-arrow" aria-label={`Previous ${title} ${accent}`} onClick={() => scroll(-1)}><ChevronLeft size={18} /></button>
            <button className="row-arrow" aria-label={`Next ${title} ${accent}`} onClick={() => scroll(1)}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>
      <div className="poster-track" data-tv-row="cards" ref={track}>
        {loading ? Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="aspect-[2/3] bg-crimson-900/50 motion-safe:animate-pulse" />
        )) : items.map((item, i) => (
          <PosterCard key={item.tvId ?? `${item.kind}-${item.tmdb_id ?? item.anilist_id ?? item.id}-${i}`}
            item={item} onSelect={onSelect} showKind={!cta} />
        ))}
      </div>
    </section>
  );
}
