// Mounted once in the App shell so the music survives navigation. It sets --music-bar
// on the root while visible, which Lumi's summon button reads to sit above it.
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Loader2, Moon, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';

import { close, currentTrack, next, previous, restoreQueue, toggle, useMusicPlayer } from './player';
import { Cover } from './Cover';
import { formatSleepCompact, formatSleepStatus, useSleepRemaining } from './sleepTimer';

const BAR_HEIGHT = '4.5rem';
// Above the phone tab bar, which already covers the home indicator; otherwise the
// bar grows by the safe area instead of squeezing its own content.
const SAFE_BOTTOM = 'max(0px, env(safe-area-inset-bottom) - var(--tab-bar, 0px))';
const TOTAL_HEIGHT = `calc(${BAR_HEIGHT} + ${SAFE_BOTTOM})`;

function SleepIndicator({ sleepTimer }) {
  const remaining = useSleepRemaining(sleepTimer);
  const status = formatSleepStatus(sleepTimer, remaining);
  const compact = formatSleepCompact(sleepTimer, remaining);
  const label = `Sleep timer: ${status}`;

  return (
    <Link
      to="/music/now"
      aria-label={label}
      title={label}
      className="flex items-center gap-1 px-2 py-1 rounded-full bg-crimson-900/50 border border-crimson-700/40 text-crimson-400 hover:text-crimson-200 text-[11px] font-bold tabular-nums flex-shrink-0 transition-colors"
    >
      <Moon className="w-3.5 h-3.5 text-crimson-500" />
      {compact ? (
        <span>{compact}</span>
      ) : (
        <span className="hidden sm:inline text-[10px] font-black uppercase tracking-widest">after this track</span>
      )}
    </Link>
  );
}

export default function MiniPlayer() {
  const state = useMusicPlayer();
  const track = currentTrack(state);
  const { pathname } = useLocation();
  // The video watch pages own the bottom of the screen for their own controls.
  const hidden = !track || pathname.startsWith('/watch') || pathname === '/music/now';

  useEffect(() => { restoreQueue(); }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--music-bar', hidden ? '0px' : TOTAL_HEIGHT);
    return () => root.style.setProperty('--music-bar', '0px');
  }, [hidden]);

  if (hidden) return null;
  const progress = state.duration > 0 ? (state.currentTime / state.duration) * 100 : 0;

  return (
    <>
      {/* Keeps the footer's last line from ending up under the bar. */}
      <div style={{ height: TOTAL_HEIGHT }} aria-hidden="true" />
      <div
        data-tv-row="mini-player"
        className="mini-player fixed inset-x-0 z-[70] bg-crimson-950/95 backdrop-blur-xl border-t border-crimson-900/60 shadow-[0_-10px_30px_rgba(0,0,0,0.4)]"
        style={{ bottom: 'var(--tab-bar, 0px)', height: TOTAL_HEIGHT, paddingBottom: SAFE_BOTTOM }}
      >
        {/* No transition: one that outlasts the gap between timeupdates (about
            250 ms) keeps the page repainting every frame for as long as music plays. */}
        <div className="absolute top-0 left-0 h-0.5 w-full origin-left bg-crimson-500" style={{ transform: `scaleX(${progress / 100})` }} />
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center gap-3">
          <Link to="/music/now" data-tv-id="mini-open" className="flex items-center gap-3 min-w-0 flex-grow group" aria-label="Open Now Playing">
            <Cover src={track.cover_url} className="w-12 h-12 rounded-lg flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-crimson-50 truncate group-hover:text-crimson-300 transition-colors">{track.title}</p>
              <p className="text-xs text-crimson-400 truncate">
                {state.error ? <span className="text-amber-400">{state.error}</span> : track.artists.join(', ')}
              </p>
            </div>
          </Link>
          {state.sleepTimer && <SleepIndicator sleepTimer={state.sleepTimer} />}
          <button data-tv-id="mini-previous" onClick={previous} aria-label="Previous" className="p-2 text-crimson-300 hover:text-white transition-colors flex-shrink-0">
            <SkipBack className="w-5 h-5" fill="currentColor" />
          </button>
          <button
            data-tv-id="mini-toggle"
            onClick={toggle}
            aria-label={state.playing ? 'Pause' : 'Play'}
            className="w-11 h-11 rounded-full bg-crimson-600 hover:bg-crimson-500 text-white flex items-center justify-center transition-all flex-shrink-0"
          >
            {state.loading ? <Loader2 className="w-5 h-5 animate-spin" />
              : state.playing ? <Pause className="w-5 h-5" fill="currentColor" />
                : <Play className="w-5 h-5 translate-x-px" fill="currentColor" />}
          </button>
          <button data-tv-id="mini-next" onClick={next} aria-label="Next" className="p-2 text-crimson-300 hover:text-white transition-colors flex-shrink-0">
            <SkipForward className="w-5 h-5" fill="currentColor" />
          </button>
          <button data-tv-id="mini-close" onClick={close} aria-label="Stop and close" className="hidden sm:block p-2 text-crimson-400 hover:text-crimson-300 transition-colors flex-shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
}
