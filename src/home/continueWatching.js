import { posterSrc } from '../browse/hubHelpers';
import { resumeInfo } from '../library/historyResume';

export function continueKind(item) {
  if (item.media_type === 'local') return 'local';
  if (item.media_type === 'movie') return 'movie';
  if (item.media_type === 'manga') return 'manga';
  if (item.media_type === 'anime') return 'anime';
  if (item.media_type === 'show') return 'show';
  if (item.anilist_id != null) return 'anime';
  if (item.tmdb_id != null) return 'show';
  if (item.local_id != null || item.id != null) return 'local';
  return 'anime';
}

function localTokenOf(item) {
  if (item.local_id != null) return item.local_id;
  if (item.id != null) return item.id;
  if (typeof item.item_key === 'string' && item.item_key.startsWith('local:')) {
    return item.item_key.split(':')[1] || null;
  }
  return null;
}

// Mirrors RecentlyWatched/HistoryCard resume routing, falling back to the
// overview page when episode or season info is absent.
export function continueWatchingHref(item) {
  if (!item) return null;
  const kind = continueKind(item);
  if (kind === 'local') {
    const token = localTokenOf(item);
    return token != null ? `/local/${token}` : null;
  }
  if (kind === 'manga') {
    return item.anilist_id != null ? `/read/${item.anilist_id}` : null;
  }
  if (kind === 'movie') {
    return item.tmdb_id != null ? `/watch-movie/${item.tmdb_id}` : null;
  }
  if (kind === 'anime') {
    if (item.anilist_id == null) return item.tmdb_id != null ? `/show/${item.tmdb_id}` : null;
    if (item.season_number != null && item.episode_number != null) {
      return resumeInfo(item).href;
    }
    return `/anime/${item.anilist_id}`;
  }
  if (kind === 'show') {
    if (item.tmdb_id == null) return null;
    if (item.season_number != null && item.episode_number != null) {
      return resumeInfo({ ...item, anilist_id: null }).href;
    }
    return `/show/${item.tmdb_id}`;
  }
  return null;
}

export function toContinueCard(item) {
  const kind = continueKind(item);
  const localId = kind === 'local' ? localTokenOf(item) : undefined;
  const fallbackId = localId ?? item.anilist_id ?? item.tmdb_id;
  // Prefixed so Continue Watching cards keep distinct focus IDs even when the
  // same title also appears in Recommended or Trending rows below.
  const tvId = item.item_key
    ? `continue-${item.item_key}`
    : fallbackId != null
      ? `continue-${kind}-${fallbackId}`
      : undefined;
  const progress = item.duration_seconds
    ? Math.min(100, Math.round(((item.position_seconds || 0) / item.duration_seconds) * 100))
    : 0;
  let episodeLabel = null;
  if (kind === 'manga' && item.episode_number != null) {
    episodeLabel = `Ch. ${item.episode_number}`;
  } else if (kind !== 'movie' && item.season_number != null && item.episode_number != null) {
    episodeLabel = `S${item.season_number} E${item.episode_number}`;
  }

  return {
    ...item,
    id: localId ?? item.id,
    kind,
    poster: posterSrc(item.poster),
    tvId,
    progress,
    episodeLabel,
  };
}

// The TV build has no manga reader, so the home row leaves reading progress out.
export function toTvContinueCards(items) {
  return items.filter((item) => continueKind(item) !== 'manga').map(toContinueCard);
}
