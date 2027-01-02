import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play, Pause, Maximize, Minimize, Settings, RotateCcw, RotateCw, PictureInPicture2,
  SkipForward, ListVideo, X, Airplay,
} from 'lucide-react';
import { useMediaActivity } from '../presence/discordPresence';
import { attachBackendAuth } from './player/backendAuth';
import { useFullscreen } from './player/useFullscreen';
import { useAutoHideControls } from './player/useAutoHideControls';
import { useAutoNext } from './player/useAutoNext';
import { useStreamDownload } from './player/useStreamDownload';
import { usePlayerShortcuts, SKIP_SECONDS } from './player/usePlayerShortcuts';
import BufferingSpinner from './player/BufferingSpinner';
import BigPlayButton from './player/BigPlayButton';
import CenterControls from './player/CenterControls';
import PlayerTitle from './player/PlayerTitle';
import PlaybackError from './player/PlaybackError';
import SkipSegmentButton from './player/SkipSegmentButton';
import AutoNextCard from './player/AutoNextCard';
import SeekBar from './player/SeekBar';
import VolumeControl from './player/VolumeControl';
import TimeReadout from './player/TimeReadout';
import SourceMenu from './player/SourceMenu';
import QualityMenu from './player/QualityMenu';
import SubtitleMenu from './player/SubtitleMenu';
import DownloadButton from './player/DownloadButton';
import PlayerEpisodeList from './player/PlayerEpisodeList';
import { preferNativeHls } from './player/playbackMode';
import { focusElement, useTvEnabled, useTvKeyHandler, useTvLayer } from '../tv';

// `mediaKey` identifies the episode `src` belongs to. Capture endpoints can serve
// every episode from the SAME url, so reloading on `src` alone would keep the old
// episode's position.
export default function CrimsonPlayer({ src, mediaKey = null, type = '', subtitles = [], poster = '', title = '', presenceState, downloadName = '', autoPlay = true, startAt = 0, onProgress, onNext, hasNext = false, nextLabel = '', skipTimes = null, sources = [], activeSourceIdx = -1, onSelectSource, onReportBroken, episodePicker = null, live = false, onFatalError = null, hlsLoader = null, canDownload = true, fullscreenTarget = null }) {
  const wrapRef = useRef(null);
  const settingsRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const readoutTimerRef = useRef(null);
  const seekHoldRef = useRef({ dir: 0, count: 0, at: 0 });
  const wasPlayingRef = useRef(false);
  // Refs so the []-dep event listeners see the latest values without re-subscribing.
  // seekedRef limits the resume seek to once per source, so it never fights a scrubbing user.
  const startAtRef = useRef(startAt);
  const seekedRef = useRef(false);
  useEffect(() => { startAtRef.current = startAt; }, [startAt]);
  const onProgressRef = useRef(onProgress);
  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  const onNextRef = useRef(onNext);
  useEffect(() => { onNextRef.current = onNext; }, [onNext]);
  // Live TV: returning true means the parent swapped `src` to a fallback, so no error screen.
  const onFatalErrorRef = useRef(onFatalError);
  useEffect(() => { onFatalErrorRef.current = onFatalError; }, [onFatalError]);
  const netRetriesRef = useRef(0);
  const lastPointerType = useRef('mouse');
  const lastTap = useRef({ time: 0, side: 0 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [pipActive, setPipActive] = useState(false);
  const [levels, setLevels] = useState([]);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [directVideo, setDirectVideo] = useState(false);
  const [airPlayAvailable, setAirPlayAvailable] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Sources, Quality and Subtitles live inside the player so none of them need leaving fullscreen.
  const [showSettings, setShowSettings] = useState(false);
  const [showEpisodes, setShowEpisodes] = useState(false);
  const [controlsFocused, setControlsFocused] = useState(false);
  const [tvReadout, setTvReadout] = useState(false);
  // -1 = off. Indexes both `tracks` and the <track> elements in DOM order.
  const [subtitleIdx, setSubtitleIdx] = useState(-1);

  const tv = useTvEnabled();
  const [tvFullscreen, setTvFullscreen] = useState(tv);

  useMediaActivity('watch', playing && !error && presenceState ? title : null, presenceState);

  const tracks = Array.isArray(subtitles) ? subtitles.filter((s) => s && s.url) : [];

  const isHls = type === 'hls' || (typeof src === 'string' && src.toLowerCase().includes('.m3u8'));

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    setLoading(true);
    setPlaying(false);
    setError(null);
    setLevels([]);
    setCurrentLevel(-1);
    setDirectVideo(false);
    setAirPlayAvailable(typeof video.webkitShowPlaybackTargetPicker === 'function');
    seekedRef.current = false;
    netRetriesRef.current = 0;

    let hls;
    let stopped = false;
    let nativeCleanup = null;

    const startHls = () => {
      setDirectVideo(false);
      // The site's CSP (`worker-src 'self'`) blocks hls.js's blob: worker, and with it
      // enabled every fragment fails silently, hence enableWorker: false.
      // hlsLoader routes fetches elsewhere: through the extension for Live TV
      // (livetv/extension.js), from Cache Storage for offline copies (offline/CacheLoader.js).
      hls = new Hls({
        maxBufferLength: 30,
        enableWorker: false,
        xhrSetup: attachBackendAuth,
        ...(hlsLoader ? { loader: hlsLoader } : {}),
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        setLevels(data.levels || []);
        if (autoPlay) video.play().catch(() => {});
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) =>
        setCurrentLevel(hls.autoLevelEnabled ? -1 : data.level));
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          // Flaky VOD hosts usually come back, so retry forever, unless a fallback
          // handler exists: then a CORS-blocked manifest must fail fast.
          if (!onFatalErrorRef.current || netRetriesRef.current < 1) {
            netRetriesRef.current += 1;
            hls.startLoad();
            return;
          }
        }
        hls.destroy();
        if (onFatalErrorRef.current?.()) return;
        setError('This stream could not be played. Try another source.');
      });
    };

    // `direct` hands the https URL to AVPlayer instead of letting media-proxy.js
    // rewrite it to crimson-proxy:, which only WebKit can load and AirPlay cannot
    // send to a TV. A source a media rule protects fails there (403 or similar),
    // then falls back to hls.js through the proxy, or to proxied native playback
    // on iOS without MSE.
    const startNative = (direct) => {
      setDirectVideo(direct);
      let settled = false;
      const onError = (event) => {
        if (stopped || settled) return;
        // The generic video error handler must not end playback while we retry.
        if (direct) event.stopImmediatePropagation();
        settled = true;
        nativeCleanup?.();
        nativeCleanup = null;
        setError(null);
        video.removeAttribute('src');
        video.load();
        if (direct && Hls.isSupported()) {
          startHls();
        } else if (direct) {
          startNative(false);
        } else {
          setError('Could not load this stream. Try another source.');
        }
      };
      const onLoaded = () => { if (autoPlay) video.play().catch(() => {}); };
      video.addEventListener('error', onError, true);
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      nativeCleanup = () => {
        video.removeEventListener('error', onError, true);
        video.removeEventListener('loadedmetadata', onLoaded);
      };
      if (direct && typeof window.CrimsonNative?.media?.playDirect === 'function') {
        window.CrimsonNative.media.playDirect(video, src);
      } else {
        video.src = src;
      }
    };

    const nativeHlsSupported = video.canPlayType('application/vnd.apple.mpegurl') !== '';
    const canPlayDirect = typeof window.CrimsonNative?.media?.playDirect === 'function'
      && /^https:\/\//i.test(src);
    if (preferNativeHls({
      isHls,
      iosApp: window.CrimsonNative?.platform === 'ios',
      nativeHlsSupported,
      hasLoader: Boolean(hlsLoader),
      canPlayDirect,
    })) {
      startNative(true);
    } else if (isHls && Hls.isSupported()) {
      startHls();
    } else if (isHls && nativeHlsSupported) {
      startNative(false);
    } else {
      video.src = src;
      setDirectVideo(window.CrimsonNative?.platform === 'ios' && !hlsLoader && video.src.startsWith('https://'));
      if (autoPlay) video.addEventListener('loadeddata', () => video.play().catch(() => {}), { once: true });
    }

    return () => {
      stopped = true;
      nativeCleanup?.();
      if (hls) { hls.destroy(); hlsRef.current = null; }
      video.removeAttribute('src');
      video.load();
    };
    // hlsLoader: a Live TV tier escalation can keep the same src but still needs a re-init.
  }, [src, mediaKey, isHls, autoPlay, reloadKey, hlsLoader]);

  const maybeResume = useCallback(() => {
    const v = videoRef.current;
    if (!v || seekedRef.current) return;
    const at = startAtRef.current || 0;
    if (at > 0 && Number.isFinite(v.duration) && at < v.duration - 1) {
      try { v.currentTime = at; } catch { /* seek not ready yet */ }
      seekedRef.current = true;
    }
  }, []);

  // The resume lookup is async and can land after loadedmetadata.
  useEffect(() => { maybeResume(); }, [startAt, maybeResume]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      const t = video.currentTime || 0;
      setCurrent(t);
      if (onProgressRef.current) onProgressRef.current(t, video.duration || 0);
    };
    const onDur = () => { setDuration(video.duration || 0); maybeResume(); };
    const onWaiting = () => setLoading(true);
    const onPlaying = () => setLoading(false);
    const onCanPlay = () => setLoading(false);
    const onVol = () => { setMuted(video.muted); setVolume(video.volume); };
    const onProgress = () => {
      try {
        const b = video.buffered;
        if (b.length) setBuffered(b.end(b.length - 1));
      } catch { /* no-op */ }
    };
    const onErr = () => {
      if (hlsRef.current) return; // hls.js reports through its own handler
      if (onFatalErrorRef.current?.()) return;
      setError('Could not load this stream. Try another source.');
    };
    const onEnter = () => setPipActive(true);
    const onLeave = () => setPipActive(false);

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDur);
    video.addEventListener('loadedmetadata', onDur);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('progress', onProgress);
    video.addEventListener('error', onErr);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDur);
      video.removeEventListener('loadedmetadata', onDur);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('progress', onProgress);
      video.removeEventListener('error', onErr);
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, []);

  // Driven by subtitleIdx rather than <track default> so the CC menu stays in control.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const tt = v.textTracks;
    for (let i = 0; i < tt.length; i++) {
      tt[i].mode = i === subtitleIdx ? 'showing' : 'disabled';
    }
  }, [subtitleIdx, tracks.length, reloadKey]);

  // The page passes its player frame so fullscreen outlives a player swap; callers
  // that render the player standalone keep fullscreening their own wrapper. The
  // video ref still rides along for the iPhone-only <video> fullscreen path.
  const { fullscreen, toggleFullscreen } = useFullscreen(fullscreenTarget ?? wrapRef, videoRef);
  const { controlsVisible, setControlsVisible, revealControls } = useAutoHideControls(videoRef, tv && controlsFocused);

  // An open menu keeps the controls up, or a touch viewer's menu fades away under their thumb.
  const chromeVisible = controlsVisible || showSettings || (!tv && !playing);
  const hasSettings = sources.length > 1 || levels.length > 1 || tracks.length > 0;

  // Capture phase so Esc closes the overlay before the browser exits fullscreen.
  // Only bound while open so it never shadows Esc otherwise.
  useEffect(() => {
    if (tv || !showEpisodes) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setShowEpisodes(false); } };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [showEpisodes, tv]);

  const op = skipTimes?.op;
  const ed = skipTimes?.ed;
  // 0.3s guard so a button doesn't flash for a frame at the very edge of a window.
  const inOpRange = !!op && current >= op.start && current < op.end - 0.3;
  const inEdRange = !!ed && current >= ed.start && current < ed.end - 0.3;

  const { autoNext, toggleAutoNext, countdown, cancelAutoNext, playNextNow } = useAutoNext({
    videoRef, onNextRef, hasNext, inEdRange, src, mediaKey, revealControls,
  });

  const skipIntro = useCallback(() => {
    const v = videoRef.current;
    if (!v || !skipTimes?.op) return;
    cancelAutoNext();
    try { v.currentTime = skipTimes.op.end; } catch { /* not seekable yet */ }
    setCurrent(v.currentTime);
    revealControls();
  }, [skipTimes, cancelAutoNext, revealControls]);

  const skipOutro = useCallback(() => {
    const v = videoRef.current;
    if (!v || !skipTimes?.ed) return;
    cancelAutoNext();
    const dur = v.duration || duration || 0;
    const target = dur ? Math.min(dur - 0.1, skipTimes.ed.end) : skipTimes.ed.end;
    try { v.currentTime = target; } catch { /* not seekable yet */ }
    setCurrent(v.currentTime);
    revealControls();
  }, [skipTimes, duration, cancelAutoNext, revealControls]);

  const togglePlayCore = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    cancelAutoNext(); // the viewer took over, so don't yank them to the next episode
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }, [cancelAutoNext]);

  const togglePlay = useCallback(() => {
    togglePlayCore();
    revealControls();
  }, [togglePlayCore, revealControls]);

  const skip = useCallback((delta, { reveal = true } = {}) => {
    const v = videoRef.current;
    if (!v || live) return;
    cancelAutoNext();
    const dur = v.duration || duration || 0;
    const target = v.currentTime + delta;
    v.currentTime = dur ? Math.min(dur, Math.max(0, target)) : Math.max(0, target);
    setCurrent(v.currentTime);
    if (reveal) revealControls();
  }, [duration, revealControls, cancelAutoNext, live]);

  // On touch a tap toggles the controls instead of pausing, which is jarring on a
  // phone, and a second quick tap on the same half seeks, as phone video apps do.
  const onVideoTap = useCallback((e) => {
    if (lastPointerType.current !== 'touch') {
      togglePlay();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX < rect.left + rect.width / 2 ? -1 : 1;
    if (!live && e.timeStamp - lastTap.current.time < 300 && side === lastTap.current.side) {
      lastTap.current = { time: 0, side: 0 };
      skip(side * SKIP_SECONDS);
      return;
    }
    lastTap.current = { time: e.timeStamp, side };
    if (controlsVisible) setControlsVisible(false);
    else revealControls();
  }, [controlsVisible, setControlsVisible, revealControls, togglePlay, skip, live]);

  const seekTo = useCallback((clientX, el) => {
    const v = videoRef.current;
    if (!v || !duration || live) return;
    cancelAutoNext();
    const rect = el.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    v.currentTime = frac * duration;
    setCurrent(v.currentTime);
  }, [duration, cancelAutoNext, live]);

  const toggleMute = useCallback(() => { const v = videoRef.current; if (v) v.muted = !v.muted; }, []);
  const changeVolume = useCallback((val) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = val; v.muted = val === 0;
  }, []);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* unsupported */ }
  }, []);

  // The settings panel stays open so the viewer can keep tuning.
  const pickLevel = useCallback((lvl) => {
    const hls = hlsRef.current;
    if (hls) { hls.currentLevel = lvl; setCurrentLevel(lvl); }
  }, []);

  const showAirPlayPicker = useCallback(() => {
    const v = videoRef.current;
    if (typeof v?.webkitShowPlaybackTargetPicker === 'function') v.webkitShowPlaybackTargetPicker();
  }, []);

  const pickSource = useCallback((idx) => {
    setShowSettings(false);
    if (idx !== activeSourceIdx) onSelectSource?.(idx);
  }, [activeSourceIdx, onSelectSource]);

  const retry = useCallback(() => { setError(null); setReloadKey((k) => k + 1); }, []);

  const { downloading, progress: dlProgress, toggleDownload } = useStreamDownload({
    src, mediaKey, type, downloadName, title, onError: setError,
  });

  usePlayerShortcuts(videoRef, { togglePlay, skip, changeVolume, toggleFullscreen, toggleMute, togglePip, revealControls }, { enabled: !tv });

  useEffect(() => {
    if (!tv) return;
    if (playing && !wasPlayingRef.current && controlsVisible) revealControls();
    wasPlayingRef.current = playing;
  }, [playing, tv, controlsVisible, revealControls]);

  useEffect(() => () => clearTimeout(readoutTimerRef.current), []);

  const showTvReadout = useCallback(() => {
    setTvReadout(true);
    if (readoutTimerRef.current) clearTimeout(readoutTimerRef.current);
    readoutTimerRef.current = setTimeout(() => setTvReadout(false), 1500);
  }, []);

  const hideTvControls = useCallback(() => {
    setControlsVisible(false);
    setTvReadout(false);
    const active = document.activeElement;
    if (active instanceof HTMLElement && wrapRef.current?.contains(active)) active.blur();
  }, [setControlsVisible]);

  const playFocusPending = useRef(false);
  const focusPlay = useCallback(() => {
    const play = wrapRef.current?.querySelector('[data-tv-id="player-play"]');
    playFocusPending.current = Boolean(play?.closest('[inert]'));
    if (!playFocusPending.current) focusElement(play);
  }, []);

  useLayoutEffect(() => {
    if (chromeVisible && playFocusPending.current) focusPlay();
  }, [chromeVisible, focusPlay]);

  useLayoutEffect(() => {
    const player = wrapRef.current;
    if (tv && showEpisodes && player && !player.contains(document.activeElement)) {
      focusElement(player.querySelector('[data-tv-id="player-episodes"]'));
    }
  }, [tv, showEpisodes]);

  useTvLayer(settingsRef, {
    active: hasSettings && showSettings && !error,
    onClose: () => setShowSettings(false),
  });

  // Media keys work even while a player menu has the layer.
  useTvKeyHandler((event) => {
    const key = event.key;
    if (key !== 'MediaPlayPause' && key !== 'MediaRewind' && key !== 'MediaFastForward') return false;
    if (event.repeat) return true;
    if (key === 'MediaPlayPause') {
      if (chromeVisible) togglePlay();
      else {
        togglePlayCore();
        setControlsVisible(false);
        setTvReadout(false);
      }
      return true;
    }
    if (live) return true;
    const delta = (key === 'MediaRewind' ? -1 : 1) * SKIP_SECONDS;
    if (chromeVisible) skip(delta);
    else {
      skip(delta, { reveal: false });
      showTvReadout();
    }
    return true;
  }, { enabled: tv, layers: true });

  useTvKeyHandler((event) => {
    const key = event.key;
    const active = document.activeElement;
    const inside = wrapRef.current?.contains(active);
    if (!tvFullscreen && !inside && active !== document.body) return false;

    if (key === 'Escape' && tvFullscreen && (!chromeVisible || !inside)) {
      setTvFullscreen(false);
      revealControls();
      focusPlay();
      return true;
    }
    if (key === 'ArrowDown' && active?.dataset?.tvId !== 'player-seek' &&
        (tvFullscreen || !chromeVisible)) {
      if (event.repeat) return true;
      revealControls();
      if (episodePicker && tvFullscreen) {
        setShowEpisodes(true);
      } else {
        focusPlay();
      }
      return true;
    }
    if (tvFullscreen && chromeVisible && !inside && (key.startsWith('Arrow') || key === 'Enter')) {
      focusPlay();
      return true;
    }
    if (!chromeVisible) {
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const dir = key === 'ArrowLeft' ? -1 : 1;
        if (event.repeat) {
          const hold = seekHoldRef.current;
          if (hold.dir !== dir) {
            hold.dir = dir;
            hold.count = 1;
            hold.at = performance.now();
          }
          hold.count += 1;
          const fast = hold.count >= 3 || performance.now() - hold.at >= 700;
          skip(dir * (fast ? SKIP_SECONDS * 3 : SKIP_SECONDS), { reveal: false });
        } else {
          seekHoldRef.current = { dir, count: 1, at: performance.now() };
          skip(dir * SKIP_SECONDS, { reveal: false });
        }
        showTvReadout();
        return true;
      }
      if (key === 'ArrowUp') {
        if (event.repeat) return true;
        revealControls();
        setTvReadout(false);
        focusPlay();
        return true;
      }
      if (key === 'Enter') {
        if (event.repeat) return true;
        togglePlayCore();
        setControlsVisible(false);
        setTvReadout(false);
        return true;
      }
      return false;
    }

    if (!inside) return false;
    if (key === 'Escape') {
      hideTvControls();
      return true;
    }
    if (document.activeElement?.dataset?.tvId === 'player-seek') {
      if (key === 'ArrowLeft') { skip(-SKIP_SECONDS); return true; }
      if (key === 'ArrowRight') { skip(SKIP_SECONDS); return true; }
      if (key === 'ArrowUp' || key === 'ArrowDown') { focusPlay(); return true; }
    }
    return false;
  }, { enabled: tv });

  return (
    <div
      ref={wrapRef}
      data-tv-row={tv && !tvFullscreen && !chromeVisible ? 'player-surface' : undefined}
      data-tv-fullscreen={tv && tvFullscreen ? '' : undefined}
      onMouseMove={tv ? undefined : revealControls}
      onMouseLeave={tv ? undefined : () => playing && setControlsVisible(false)}
      onFocusCapture={() => { if (tv) setControlsFocused(true); }}
      onBlurCapture={(e) => { if (tv && !e.currentTarget.contains(e.relatedTarget)) setControlsFocused(false); }}
      // A size container, so the controls fit the player's own width (a phone's
      // upright player is far narrower than its screen).
      className="absolute inset-0 [container-type:size] bg-black overflow-hidden select-none"
      style={{ cursor: controlsVisible ? 'default' : 'none' }}
    >
      <video
        ref={videoRef}
        data-tv-id={tv ? 'player-video' : undefined}
        tabIndex={tv ? (tvFullscreen || chromeVisible ? -1 : 0) : undefined}
        onFocus={() => {
          if (!tv || tvFullscreen || chromeVisible) return;
          focusPlay();
          revealControls();
        }}
        poster={poster || undefined}
        playsInline
        x-webkit-airplay="allow"
        // Cross-origin <track>s need CORS, but forcing it always would make plain
        // playback depend on CORS headers.
        crossOrigin={tracks.length ? 'anonymous' : undefined}
        onPointerDown={(e) => { lastPointerType.current = e.pointerType || 'mouse'; }}
        onClick={onVideoTap}
        className="w-full h-full bg-black object-contain touch-manipulation"
      >
        {tracks.map((s, i) => (
          <track
            key={`${s.url}-${i}`}
            kind="subtitles"
            src={s.url}
            srcLang={s.lang || undefined}
            label={s.label || s.lang || `Track ${i + 1}`}
          />
        ))}
      </video>

      {loading && !error && <BufferingSpinner />}

      {!playing && !loading && !error && countdown === null && (!tv || controlsVisible) && (
        <div className="@max-lg:hidden pointer-coarse:hidden">
          <BigPlayButton onPlay={togglePlay} />
        </div>
      )}

      {!tv && !loading && !error && countdown === null && (
        <CenterControls playing={playing} live={live} visible={chromeVisible} onTogglePlay={togglePlay} onSkip={skip} />
      )}

      <PlayerTitle title={title} visible={chromeVisible} />

      {error && <PlaybackError message={error} onRetry={retry} />}

      {tv && !chromeVisible && tvReadout && !live && !error && (
        <div data-tv-readout className="absolute inset-x-0 bottom-[7%] z-30 flex justify-center pointer-events-none">
          <div className="px-4 py-1.5 rounded-xl bg-crimson-950/85 border border-crimson-500/30 backdrop-blur-md">
            <TimeReadout live={live} current={current} duration={duration} />
          </div>
        </div>
      )}

      {!error && countdown === null && (inOpRange || inEdRange) && (
        <SkipSegmentButton
          label={inOpRange ? 'Skip Intro' : 'Skip Outro'}
          onSkip={inOpRange ? skipIntro : skipOutro}
        />
      )}

      {countdown !== null && !error && (
        <AutoNextCard countdown={countdown} nextLabel={nextLabel} onPlayNow={playNextNow} onCancel={cancelAutoNext} />
      )}

      {!error && (
        <div
          data-player-controls
          onClick={(e) => e.stopPropagation()}
          inert={!chromeVisible}
          // Only the controls take taps; the gradient above them leaves the picture
          // tappable. The safe-area paddings matter once the player fills a phone.
          className={`absolute bottom-0 inset-x-0 px-3 @lg:px-6 pb-1 @lg:pb-4 pt-12 @lg:pt-20 phone-landscape:pl-[max(1.5rem,env(safe-area-inset-left))] phone-landscape:pr-[max(1.5rem,env(safe-area-inset-right))] phone-landscape:pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-crimson-950 via-crimson-950/70 to-transparent pointer-events-none transition-opacity duration-500 ${chromeVisible ? 'opacity-100 [&>*]:pointer-events-auto' : 'opacity-0'}`}
        >
          {!live && <div data-tv-row={tv ? 'player-seek' : undefined}><SeekBar current={current} duration={duration} buffered={buffered} seekTo={seekTo} focusable={tv} /></div>}

          <div data-tv-row="player-controls" className="flex items-center gap-1.5 sm:gap-2.5 text-crimson-100">
            <div className={`${tv ? 'flex' : '@max-lg:hidden pointer-coarse:hidden flex'} items-center gap-0.5 sm:gap-1 rounded-2xl bg-crimson-950/40 border border-white/5 p-1 backdrop-blur-sm`}>
              <button data-tv-id="player-play" onClick={togglePlay} className="grid place-items-center w-10 h-10 rounded-xl bg-crimson-600 hover:bg-crimson-500 text-white shadow-[0_0_18px_rgba(255,0,60,0.45)] transition-all active:scale-90" aria-label={playing ? 'Pause' : 'Play'}>
                {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current translate-x-px" />}
              </button>

              {!live && (
                <>
                  <button data-tv-id="player-back-10" onClick={() => skip(-SKIP_SECONDS)} className="relative p-2 rounded-xl hover:bg-crimson-500/20 hover:text-white transition-all active:scale-90" aria-label={`Back ${SKIP_SECONDS} seconds`}>
                    <RotateCcw className="w-5 h-5" />
                    <span className="absolute inset-0 grid place-items-center text-[11px] font-black tabular-nums pointer-events-none">{SKIP_SECONDS}</span>
                  </button>
                  <button data-tv-id="player-forward-10" onClick={() => skip(SKIP_SECONDS)} className="relative p-2 rounded-xl hover:bg-crimson-500/20 hover:text-white transition-all active:scale-90" aria-label={`Forward ${SKIP_SECONDS} seconds`}>
                    <RotateCw className="w-5 h-5" />
                    <span className="absolute inset-0 grid place-items-center text-[11px] font-black tabular-nums pointer-events-none">{SKIP_SECONDS}</span>
                  </button>
                </>
              )}
            </div>

            {!tv && <VolumeControl muted={muted} volume={volume} onToggleMute={toggleMute} onChangeVolume={changeVolume} />}

            <TimeReadout live={live} current={current} duration={duration} />

            <div className="flex-1" />

            {onNext && (
              <button
                data-tv-id="player-auto-next"
                onClick={toggleAutoNext}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl bg-crimson-950/40 border transition-all active:scale-95 hover:text-white ${
                  autoNext ? 'border-crimson-500/60 text-crimson-50' : 'border-white/5 hover:border-crimson-500/50'
                }`}
                aria-label="Auto-play next episode"
                aria-pressed={autoNext}
                title={autoNext ? 'Auto-Next: on' : 'Auto-Next: off'}
              >
                <SkipForward className={`w-4 h-4 ${autoNext ? 'text-crimson-400' : 'text-crimson-500'}`} />
                <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">
                  Auto {autoNext ? 'On' : 'Off'}
                </span>
              </button>
            )}

            {episodePicker && (
              <button
                data-tv-id="player-episodes"
                onClick={() => { setShowSettings(false); revealControls(); setShowEpisodes((s) => !s); }}
                // An upright phone lists the episodes on the page right below the player.
                className={`${tv ? 'flex' : '@max-lg:hidden flex'} items-center gap-2 px-3 py-2 rounded-xl bg-crimson-950/40 border transition-all active:scale-95 hover:text-white ${
                  showEpisodes ? 'border-crimson-500/60 text-crimson-50' : 'border-white/5 hover:border-crimson-500/50'
                }`}
                aria-label="Episodes"
                aria-pressed={showEpisodes}
                title="Seasons &amp; Episodes"
              >
                <ListVideo className={`w-4 h-4 ${showEpisodes ? 'text-crimson-400' : 'text-crimson-500'}`} />
                <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">Episodes</span>
              </button>
            )}

            {hasSettings && (
              <button
                data-tv-id="player-settings"
                onClick={() => { setShowEpisodes(false); setShowSettings((s) => !s); revealControls(); }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl bg-crimson-950/40 border transition-all active:scale-95 hover:text-white ${
                  showSettings ? 'border-crimson-500/60 text-crimson-50' : 'border-white/5 hover:border-crimson-500/50'
                }`}
                aria-label="Settings"
                aria-pressed={showSettings}
                title="Sources · Quality · Subtitles"
              >
                <Settings className={`w-4 h-4 transition-transform duration-500 ${showSettings ? 'rotate-90 text-crimson-400' : 'text-crimson-500'}`} />
              </button>
            )}

            {tv ? (
              <button
                data-tv-id="player-fullscreen"
                aria-label={tvFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                onClick={() => setTvFullscreen(!tvFullscreen)}
                className="shrink-0 p-2 rounded-xl"
              >
                {tvFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
              </button>
            ) : (
            <div className="flex items-center gap-0.5 rounded-2xl bg-crimson-950/40 border border-white/5 p-1 backdrop-blur-sm">
              {/* An endless live stream never finishes saving. */}
              {/* A small player leaves saving to the page's own button, unless a save is under way. */}
              {!live && canDownload && (
                <div className={`flex ${downloading ? '' : '@max-lg:hidden'}`}>
                  <DownloadButton downloading={downloading} progress={dlProgress} onClick={toggleDownload} />
                </div>
              )}

              {directVideo && airPlayAvailable && (
                <button onClick={showAirPlayPicker} className="p-2 rounded-xl hover:bg-crimson-500/20 hover:text-white transition-all active:scale-90" aria-label="AirPlay" title="AirPlay">
                  <Airplay className="w-5 h-5" />
                </button>
              )}

              {document.pictureInPictureEnabled && (
                <button onClick={togglePip} className={`p-2 rounded-xl hover:bg-crimson-500/20 hover:text-white transition-all active:scale-90 ${pipActive ? 'text-crimson-400' : ''}`} aria-label="Picture in picture">
                  <PictureInPicture2 className="w-5 h-5" />
                </button>
              )}

              <button onClick={toggleFullscreen} className="p-2 rounded-xl hover:bg-crimson-500/20 hover:text-white transition-all active:scale-90" aria-label="Fullscreen">
                {fullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
              </button>
            </div>
            )}
          </div>
        </div>
      )}

      {hasSettings && showSettings && !error && (
        // Above the control bar; a small player has no room for a popup, so there
        // the menu covers the player, as the episode list does.
        <div ref={settingsRef} className="cp-rise absolute bottom-24 right-4 sm:right-6 phone-landscape:right-[max(1.5rem,env(safe-area-inset-right))] w-72 max-h-[calc(100%-7.5rem)] @max-lg:inset-0 @max-lg:w-auto @max-lg:max-h-none @max-lg:rounded-none @max-lg:border-0 overflow-y-auto no-scrollbar rounded-2xl bg-crimson-950/95 border border-crimson-500/20 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.7)] z-50 divide-y divide-white/5">
          <div className="hidden @max-lg:flex sticky top-0 z-10 items-center justify-between px-4 py-3 bg-crimson-950">
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400">Settings</span>
            <button onClick={() => setShowSettings(false)} className="p-1.5 rounded-lg text-crimson-300 hover:text-white" aria-label="Close settings">
              <X className="w-4 h-4" />
            </button>
          </div>
          {sources.length > 1 && (
            <SourceMenu
              sources={sources}
              activeSourceIdx={activeSourceIdx}
              onPick={pickSource}
              onReportBroken={onReportBroken}
              onClose={() => setShowSettings(false)}
            />
          )}
          {levels.length > 1 && <QualityMenu levels={levels} currentLevel={currentLevel} onPick={pickLevel} />}
          {tracks.length > 0 && <SubtitleMenu tracks={tracks} selectedIdx={subtitleIdx} onSelect={setSubtitleIdx} />}
        </div>
      )}

      {/* Inside the player wrapper so it's reachable in fullscreen. */}
      {episodePicker && showEpisodes && (
        <PlayerEpisodeList picker={episodePicker} title={title} onClose={() => setShowEpisodes(false)} />
      )}
    </div>
  );
}
