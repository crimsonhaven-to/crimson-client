import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { SKIP_SECONDS } from './usePlayerShortcuts';

function SkipButton({ delta, interactive, onSkip, tvId }) {
  const Icon = delta < 0 ? RotateCcw : RotateCw;
  return (
    <button
      data-tv-id={tvId}
      onClick={() => onSkip(delta)}
      className={`relative grid place-items-center w-12 h-12 rounded-full bg-crimson-950/50 border border-white/10 backdrop-blur-md text-crimson-50 active:scale-90 transition-transform ${interactive ? 'pointer-events-auto' : ''}`}
      aria-label={`${delta < 0 ? 'Back' : 'Forward'} ${SKIP_SECONDS} seconds`}
    >
      <Icon className="w-6 h-6" />
      <span className="absolute inset-0 grid place-items-center text-[10px] font-black tabular-nums">{SKIP_SECONDS}</span>
    </button>
  );
}

// The touch layout: the buttons a thumb needs most sit in the middle of the picture
// instead of in the bottom bar, as in a phone's own video player.
export default function CenterControls({ playing, live, visible, onTogglePlay, onSkip }) {
  return (
    <div inert={!visible} aria-hidden={!visible} className={`absolute inset-0 z-10 hidden @max-lg:flex pointer-coarse:flex items-center justify-center gap-8 @lg:gap-14 pointer-events-none transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
      {!live && <SkipButton delta={-SKIP_SECONDS} interactive={visible} onSkip={onSkip} tvId="player-back-10" />}
      <button
        data-tv-id="player-play"
        onClick={onTogglePlay}
        className={`grid place-items-center w-16 h-16 rounded-full bg-crimson-600/90 text-white shadow-[0_0_40px_rgba(255,0,60,0.5)] active:scale-90 transition-transform ${visible ? 'pointer-events-auto' : ''}`}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current translate-x-0.5" />}
      </button>
      {!live && <SkipButton delta={SKIP_SECONDS} interactive={visible} onSkip={onSkip} tvId="player-forward-10" />}
    </div>
  );
}
