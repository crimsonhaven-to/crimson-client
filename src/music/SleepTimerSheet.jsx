import { useEffect } from 'react';
import { Check, Moon, X } from 'lucide-react';

import Sheet from './Sheet';
import {
  clearSleepTimer,
  setSleepTimer,
  setSleepTimerEndOfTrack,
  SLEEP_TIMER_PRESETS,
} from './player';
import { formatSleepStatus } from './sleepTimer';

export default function SleepTimerSheet({ sleepTimer, remaining, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const status = formatSleepStatus(sleepTimer, remaining);
  const pickMinutes = (minutes) => {
    setSleepTimer(minutes);
    onClose();
  };
  const pickEndOfTrack = () => {
    setSleepTimerEndOfTrack();
    onClose();
  };
  const pickOff = () => {
    clearSleepTimer();
    onClose();
  };

  const rowClass = (active) => (
    `w-full flex items-center justify-between px-4 py-3 rounded-2xl border text-left transition-colors ${
      active
        ? 'bg-crimson-500/15 border-crimson-500/50 text-crimson-50'
        : 'bg-crimson-950/40 border-crimson-900/60 text-crimson-200 hover:border-crimson-700/60 hover:text-white'
    }`
  );

  return (
    <Sheet label="Sleep timer" onClose={onClose} className="sm:max-w-sm p-5 space-y-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-grow">
          <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-crimson-500">
            <Moon className="w-3.5 h-3.5" /> Sleep timer
          </p>
          <p className="text-xs text-crimson-400 mt-1 tabular-nums">
            {sleepTimer
              ? (sleepTimer.endOfTrack ? 'Pausing after this track' : `Pausing in ${status}`)
              : 'Stop playback automatically'}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-crimson-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="space-y-2" role="group" aria-label="Sleep timer options">
        {SLEEP_TIMER_PRESETS.map((minutes) => {
          const active = Boolean(sleepTimer && !sleepTimer.endOfTrack && sleepTimer.minutes === minutes);
          return (
            <button
              key={minutes}
              type="button"
              onClick={() => pickMinutes(minutes)}
              aria-pressed={active}
              aria-label={`Sleep timer ${minutes} minutes`}
              className={rowClass(active)}
            >
              <span className="text-sm font-bold">{minutes} minutes</span>
              {active && (
                <span className="flex items-center gap-2 text-xs font-bold text-crimson-400 tabular-nums">
                  <span>{status}</span>
                  <Check className="w-4 h-4 text-crimson-500" />
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={pickEndOfTrack}
          aria-pressed={Boolean(sleepTimer?.endOfTrack)}
          aria-label="Sleep timer at end of track"
          className={rowClass(Boolean(sleepTimer?.endOfTrack))}
        >
          <span className="text-sm font-bold">End of track</span>
          {sleepTimer?.endOfTrack && (
            <span className="flex items-center gap-2 text-xs font-bold text-crimson-400">
              <span>after this track</span>
              <Check className="w-4 h-4 text-crimson-500" />
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={pickOff}
          aria-pressed={!sleepTimer}
          aria-label="Turn sleep timer off"
          className={rowClass(!sleepTimer)}
        >
          <span className="text-sm font-bold">Off</span>
          {!sleepTimer && <Check className="w-4 h-4 text-crimson-500" />}
        </button>
      </div>
    </Sheet>
  );
}
