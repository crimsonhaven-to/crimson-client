// Derives remaining sleep-timer seconds inside the component so the player
// module does not emit a store update every second.
import { useEffect, useState } from 'react';

import { formatTime } from './queue';

export function useSleepRemaining(sleepTimer) {
  const endsAt = sleepTimer?.endsAt ?? null;
  const maxSeconds = sleepTimer?.minutes ? sleepTimer.minutes * 60 : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!endsAt) return undefined;
    const tick = () => setNow(Date.now());
    const initial = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [endsAt]);

  if (!endsAt) return null;
  const raw = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return maxSeconds !== null ? Math.min(maxSeconds, raw) : raw;
}

export function formatSleepStatus(sleepTimer, remainingSeconds) {
  if (!sleepTimer) return null;
  if (sleepTimer.endOfTrack) return 'after this track';
  return formatTime(remainingSeconds ?? sleepTimer.minutes * 60);
}

export function formatSleepCompact(sleepTimer, remainingSeconds) {
  if (!sleepTimer || sleepTimer.endOfTrack) return null;
  const seconds = remainingSeconds ?? sleepTimer.minutes * 60;
  return seconds < 60 ? `${seconds}s` : `${Math.ceil(seconds / 60)}m`;
}
