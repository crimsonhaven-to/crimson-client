import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Trash2 } from 'lucide-react';

import { estimate as estimateStorage } from '../deviceCache';
import { formatBytes } from '../formatBytes';
import ConfirmDialog from '../library/ConfirmDialog';
import { forgetDownloads, useDownloads } from '../music/downloads';
import DownloadFolder from '../native/DownloadFolder';
import { forgetVideoDownloads } from '../offline/queue';
import { titlesOf, useVideoDownloads } from '../offline/store';
import { useTvEnabled } from '../tv';

export default function TvStorageCard() {
  const tv = useTvEnabled();
  const { entries } = useVideoDownloads();
  const music = useDownloads();
  const [storage, setStorage] = useState(undefined);
  const [pendingClear, setPendingClear] = useState(null);
  const [clearing, setClearing] = useState(false);

  const videoCount = Object.keys(entries).length;
  const videoBytes = titlesOf(entries).reduce((sum, title) => sum + title.bytes, 0);
  const musicPlaylistCount = Object.keys(music.saved).length;
  const musicSongCount = music.stored.size;
  const hasMusic = musicPlaylistCount > 0 || musicSongCount > 0;

  const refreshUsage = useCallback(() => {
    let active = true;
    estimateStorage()
      .then((result) => { if (active) setStorage(result ?? null); })
      .catch(() => { if (active) setStorage(null); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!tv) return undefined;
    return refreshUsage();
  }, [tv, entries, music.saved, music.stored, refreshUsage]);

  if (!tv) return null;

  const confirmClear = async () => {
    const target = pendingClear;
    if (!target || clearing) return;
    setClearing(true);
    try {
      if (target === 'video') await forgetVideoDownloads();
      else if (target === 'music') await forgetDownloads();
    } finally {
      setClearing(false);
      setPendingClear(null);
      refreshUsage();
    }
  };

  let usageText = 'Calculating...';
  if (storage === null) {
    usageText = 'Unavailable';
  } else if (storage?.usage != null) {
    usageText = storage.quota
      ? `${formatBytes(storage.usage)} of ${formatBytes(storage.quota)}`
      : formatBytes(storage.usage);
  }

  const videoText = videoCount === 0
    ? 'None saved'
    : `${videoCount} ${videoCount === 1 ? 'item' : 'items'} (${formatBytes(videoBytes)})`;

  const musicText = !hasMusic
    ? 'None saved'
    : `${musicPlaylistCount} ${musicPlaylistCount === 1 ? 'playlist' : 'playlists'}, ${musicSongCount} ${musicSongCount === 1 ? 'song' : 'songs'}`;

  return (
    <div className="preference-panel space-y-6 relative overflow-hidden">
      <div className="space-y-3 relative z-10">
        <div className="flex items-center gap-3 text-crimson-500">
          <HardDrive className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">Storage &amp; Downloads</h3>
        </div>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
          Manage offline videos and music stored on this TV. Clearing downloads frees space without touching your
          watchlists or playlists.
        </p>
      </div>

      <dl className="relative z-10 grid gap-3 sm:grid-cols-3 text-xs">
        <div className="p-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/50 space-y-1">
          <dt className="text-[11px] font-black uppercase tracking-widest text-crimson-400">Storage Used</dt>
          <dd className="text-sm font-bold text-crimson-50 tabular-nums" data-testid="tv-storage-used">{usageText}</dd>
        </div>
        <div className="p-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/50 space-y-1">
          <dt className="text-[11px] font-black uppercase tracking-widest text-crimson-400">Video Downloads</dt>
          <dd className="text-sm font-bold text-crimson-50 tabular-nums" data-testid="tv-storage-videos">{videoText}</dd>
        </div>
        <div className="p-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/50 space-y-1">
          <dt className="text-[11px] font-black uppercase tracking-widest text-crimson-400">Music Downloads</dt>
          <dd className="text-sm font-bold text-crimson-50 tabular-nums" data-testid="tv-storage-music">{musicText}</dd>
        </div>
      </dl>

      <div className="relative z-10">
        <DownloadFolder onMoved={refreshUsage} />
      </div>

      <div className="relative z-10 flex flex-wrap gap-3" data-tv-row="tv-storage-actions">
        <button
          type="button"
          data-tv-id="tv-storage-clear-videos"
          disabled={videoCount === 0 || clearing}
          onClick={() => setPendingClear('video')}
          className="px-6 py-3.5 rounded-2xl bg-crimson-900/50 hover:bg-crimson-800 border border-crimson-800 disabled:opacity-40 text-crimson-200 font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" /> Clear Video Downloads
        </button>
        <button
          type="button"
          data-tv-id="tv-storage-clear-music"
          disabled={!hasMusic || clearing}
          onClick={() => setPendingClear('music')}
          className="px-6 py-3.5 rounded-2xl bg-crimson-900/50 hover:bg-crimson-800 border border-crimson-800 disabled:opacity-40 text-crimson-200 font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" /> Clear Music Downloads
        </button>
      </div>

      {pendingClear === 'video' && (
        <ConfirmDialog
          title="Clear Video Downloads?"
          confirmLabel={clearing ? 'Clearing...' : 'Clear Videos'}
          busy={clearing}
          onCancel={() => { if (!clearing) setPendingClear(null); }}
          onConfirm={confirmClear}
        >
          Remove all {videoCount} offline video {videoCount === 1 ? 'download' : 'downloads'} ({formatBytes(videoBytes)})
          from this device? You can download them again later.
        </ConfirmDialog>
      )}

      {pendingClear === 'music' && (
        <ConfirmDialog
          title="Clear Music Downloads?"
          confirmLabel={clearing ? 'Clearing...' : 'Clear Music'}
          busy={clearing}
          onCancel={() => { if (!clearing) setPendingClear(null); }}
          onConfirm={confirmClear}
        >
          Remove all downloaded music ({musicText}) from this device? Your playlists stay in your library.
        </ConfirmDialog>
      )}
    </div>
  );
}
