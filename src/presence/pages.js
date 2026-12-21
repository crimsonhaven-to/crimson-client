import { matchPath } from 'react-router-dom';

// Only the labels go to Discord. Paths can contain room IDs, file tokens and share links.
const pages = [
  ['/', 'Browsing the archives…'],
  ['/anime', 'Browsing anime', 'Exploring the anime archive'],
  ['/catalogue', 'Browsing anime', 'Exploring the anime archive'],
  ['/shows', 'Browsing TV shows', 'Looking for the next series'],
  ['/movies', 'Browsing movies', 'Picking a feature for tonight'],
  ['/manga', 'Browsing manga', 'Searching the shelves'],
  ['/live', 'Checking Live TV…', 'Scanning the crimson airwaves'],
  ['/local', 'Browsing the Local Vault', 'Exploring the media library'],
  ['/anime/:anilistId', 'Checking out an anime'],
  ['/show/:tmdbId', 'Checking out a TV show'],
  ['/movie/:tmdbId', 'Checking out a movie'],
  ['/local/:token', 'Checking out a local title'],
  ['/manga/:anilistId', 'Checking out a manga'],
  ['/watch/:anilistId/:season?/:episode?', 'In the anime player'],
  ['/watch-show/:tmdbId/:season?/:episode?', 'In the TV player'],
  ['/watch-movie/:tmdbId', 'In the movie player'],
  ['/watch-local/:token', 'In the Local Vault player'],
  ['/watch-live/:channelId', 'Tuning in to Live TV…'],
  ['/read/:anilistId/:chapterId?', 'In the manga reader'],
  ['/downloads', 'Managing downloads', 'Saving stories for offline viewing'],
  ['/downloads/watch/:id', 'In the offline player'],
  ['/music', 'Browsing music', 'Exploring the music library'],
  ['/music/all-titles', 'Browsing all songs'],
  ['/music/playlist/:id', 'Browsing a playlist'],
  ['/music/now', 'Checking the music queue'],
  ['/music/connect', 'Connecting Spotify'],
  ['/music/song/:token', 'Checking out a shared song'],
  ['/watchlists', 'Combing the watchlists', 'Tending her crimson reliquary'],
  ['/favorites', 'Combing the watchlists', 'Tending her crimson reliquary'],
  ['/recently-watched', 'Looking through watch history', 'Revisiting recent echoes'],
  ['/calendar', 'Checking the airing calendar', 'Counting down to the next episode'],
  ['/wrapped', 'Revisiting Crimson Wrapped'],
  ['/messages/:roomId?', 'Checking messages'],
  ['/account', 'Managing account settings'],
  ['/settings', 'Adjusting preferences'],
  ['/admin', 'Visiting the Admin Sanctum'],
  ['/about', 'Reading about Crimson Haven'],
  ['/support', 'Exploring ways to support the Haven'],
  ['/supporters', 'Visiting the supporter hall'],
  ['/disclaimer', 'Reading the disclaimer and privacy policy'],
  ['/changelog', 'Catching up on the changelog'],
  ['/extension', 'Checking out Crimson Companion'],
  ['/lumi', "Visiting Lumi's secret shrine"],
  ['*', 'Lost in the archives', 'Looking for a way back home'],
];

export function pageScene(pathname) {
  const [, details, state = "Beneath Luminas' crimson gaze"] = pages.find(([path]) => matchPath(path, pathname));
  return { kind: 'page', details, state };
}
