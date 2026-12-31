import { describe, expect, it } from 'vitest';

import { continueWatchingHref, toContinueCard, toTvContinueCards } from './continueWatching';

describe('continueWatchingHref', () => {
  it('routes anime, show, movie, manga and local items to their resume paths', () => {
    expect(continueWatchingHref({
      media_type: 'anime', anilist_id: 1001, tmdb_id: 5001, season_number: 1, episode_number: 4,
    })).toBe('/watch/1001/1/4');

    expect(continueWatchingHref({
      media_type: 'show', tmdb_id: 7002, season_number: 2, episode_number: 6,
    })).toBe('/watch-show/7002/2/6');

    expect(continueWatchingHref({
      media_type: 'movie', tmdb_id: 8003,
    })).toBe('/watch-movie/8003');

    expect(continueWatchingHref({
      media_type: 'local', local_id: 'vault-42', season_number: 1, episode_number: 2,
    })).toBe('/local/vault-42');

    expect(continueWatchingHref({
      media_type: 'manga', anilist_id: 2001, episode_number: 12,
    })).toBe('/read/2001');
  });

  it('falls back to overview when episode or season is missing', () => {
    expect(continueWatchingHref({
      media_type: 'anime', anilist_id: 1001, season_number: null, episode_number: null,
    })).toBe('/anime/1001');

    expect(continueWatchingHref({
      media_type: 'show', tmdb_id: 7002, season_number: 1, episode_number: null,
    })).toBe('/show/7002');
  });

  it('returns null when identifiers are missing', () => {
    expect(continueWatchingHref({ media_type: 'movie' })).toBeNull();
    expect(continueWatchingHref({ media_type: 'local' })).toBeNull();
  });
});

describe('toContinueCard', () => {
  it('produces stable prefixed TV ids, episode labels and progress percentages', () => {
    const card = toContinueCard({
      item_key: 'anime:1001:1:4',
      media_type: 'anime',
      anilist_id: 1001,
      tmdb_id: 5001,
      season_number: 1,
      episode_number: 4,
      title: 'Anime 01',
      poster: 'https://example.com/p.jpg',
      position_seconds: 720,
      duration_seconds: 1440,
    });
    expect(card.kind).toBe('anime');
    expect(card.tvId).toBe('continue-anime:1001:1:4');
    expect(card.progress).toBe(50);
    expect(card.episodeLabel).toBe('S1 E4');
  });
});

describe('toTvContinueCards', () => {
  it('keeps video progress and drops manga, which the TV has no reader for', () => {
    const cards = toTvContinueCards([
      { item_key: 'manga:9001:1', media_type: 'manga', anilist_id: 9001, episode_number: 12, title: 'Manga 01' },
      { item_key: 'anime:1001:1:4', media_type: 'anime', anilist_id: 1001, season_number: 1, episode_number: 4, title: 'Anime 01' },
      { item_key: 'movie:8001', media_type: 'movie', tmdb_id: 8001, title: 'Movie 01' },
    ]);
    expect(cards.map((card) => card.tvId)).toEqual(['continue-anime:1001:1:4', 'continue-movie:8001']);
  });
});
