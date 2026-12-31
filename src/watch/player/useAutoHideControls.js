import { useEffect, useRef, useState, useCallback } from 'react';

export function useAutoHideControls(videoRef, pinned = false) {
  const hideTimer = useRef(null);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const [controlsVisible, setControlsVisible] = useState(true);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!pinnedRef.current && videoRef.current && !videoRef.current.paused) setControlsVisible(false);
    }, 2800);
  }, [videoRef]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    if (pinned) {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      return;
    }
    if (controlsVisible && videoRef.current && !videoRef.current.paused) scheduleHide();
  }, [pinned, controlsVisible, scheduleHide, videoRef]);

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  return { controlsVisible, setControlsVisible, revealControls };
}
