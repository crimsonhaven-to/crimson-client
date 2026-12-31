import { useLayoutEffect } from 'react';

import { useTvEnabled } from './context';

// A player opened by deep link has no in-app caller. Record where Back should
// land on the entry itself so episode changes stay replaces and never grow it.
export function usePlayerHistory(fallback) {
  const tv = useTvEnabled();

  useLayoutEffect(() => {
    if (!tv || !fallback) return;
    const state = window.history.state;
    if ((state?.idx ?? 0) === 0 && state?.tvBack !== fallback) {
      window.history.replaceState({ ...state, tvBack: fallback }, '');
    }
  }, [tv, fallback]);
}
