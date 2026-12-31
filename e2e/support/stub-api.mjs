// Minimal fake of the backend routes the browser tests touch. State lives in
// memory and resets through /__stub/reset between runs.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.STUB_PORT || 5199);

const anime = (i) => ({
  kind: 'anime', anilist_id: 1000 + i, tmdb_id: 5000 + i, title: `Anime ${String(i).padStart(2, '0')}`, poster: '',
});
const show = (i) => ({
  kind: 'show', tmdb_id: 7000 + i, title: `Show ${String(i).padStart(2, '0')}`, poster: '',
});
const movie = (i) => ({
  kind: 'movie', tmdb_id: 8000 + i, title: `Movie ${String(i).padStart(2, '0')}`, poster: '',
});
const manga = (i) => ({
  kind: 'manga', anilist_id: 2000 + i, title: `Manga ${String(i).padStart(2, '0')}`, poster: '',
});

const pick = (i) => ({
  kind: 'anime', anilist_id: 3000 + i, tmdb_id: 6000 + i, title: `Pick ${String(i).padStart(2, '0')}`, poster: '',
});

const range = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));

const fixtures = {
  recs: range(12, pick),
  anime: range(9, anime),
  shows: range(8, show),
  movies: range(7, movie),
  manga: range(10, manga),
};

const initialFavorites = () => [
  { list_name: 'favorites', anilist_id: 1001, media_type: null, title: 'Anime 01', poster: '', added_at: '2026-12-01T10:00:00Z' },
  { list_name: 'favorites', anilist_id: 1002, media_type: null, title: 'Anime 02', poster: '', added_at: '2026-12-02T10:00:00Z' },
  { list_name: 'favorites', anilist_id: 1003, media_type: null, title: 'Anime 03', poster: '', added_at: '2026-12-03T10:00:00Z' },
  { list_name: 'favorites', anilist_id: 1004, media_type: null, title: 'Anime 04', poster: '', added_at: '2026-12-04T10:00:00Z' },
];

const recentItem = (i) => ({
  item_key: `anime:${1000 + i}:1:1`,
  anilist_id: 1000 + i,
  tmdb_id: 5000 + i,
  media_type: 'anime',
  title: `Anime ${String(i).padStart(2, '0')}`,
  poster: '',
  season_number: 1,
  episode_number: 1,
  position_seconds: 300,
  duration_seconds: 1440,
  status: 'watching',
  updated_at: new Date(Date.UTC(2026, 11, 30, 12 - i)).toISOString(),
});

const initialRecent = () => range(3, recentItem);

const STUB_PUBLIC_KEY = 'tn-shgUpARSbGl5q8jKJhFgH6k0rBuw1nAbyZQ1ihhg';

const initialRoomMessage = {
  id: 1,
  body: 'Hello from the stub',
  attachment: null,
  created_at: '2026-12-30T12:00:00Z',
  mine: false,
  sender: { handle: 'ami', username: 'ami', avatar_url: null },
};

let nextMessageId = 2;

let state = {
  favorites: initialFavorites(),
  recent: initialRecent(),
  continueWatching: [],
  continueWatchingByToken: new Map(),
  chatByToken: new Map(),
  e2eeTokens: new Set(),
  delays: {},
  hits: [],
  devices: new Map(),
};

const authToken = (req) => req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function send(res, status, body) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
  });
}

const matchFavorite = (row, params) => {
  const list = params.get('list_name');
  if (list && row.list_name !== list) return false;
  const anilist = params.get('anilist_id');
  if (anilist) return String(row.anilist_id) === anilist && (params.get('media_type') || null) === row.media_type;
  const tmdb = params.get('tmdb_id');
  if (tmdb) return String(row.tmdb_id) === tmdb && (params.get('media_type') || null) === row.media_type;
  return false;
};

const testVideo = readFileSync(fileURLToPath(new URL('./test-video.webm', import.meta.url)));

async function route(req, res, url) {
  const path = url.pathname;
  const params = url.searchParams;

  if (path === '/test-video.webm') {
    const range = req.headers.range;
    const match = range && /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), testVideo.length - 1) : testVideo.length - 1;
      const chunk = testVideo.subarray(start, end + 1);
      res.writeHead(206, { ...CORS, 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${testVideo.length}`, 'Content-Length': chunk.length });
      res.end(chunk);
      return;
    }
    res.writeHead(200, { ...CORS, 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Length': testVideo.length });
    res.end(testVideo);
    return;
  }
  if (path.startsWith('/watch/')) {
    const origin = `http://127.0.0.1:${PORT}`;
    const lines = [
      { type: 'meta', title: 'Anime 04' },
      { type: 'stream', source: 'Stub', streamType: 'video', language: 'sub', url: `${origin}/test-video.webm` },
      { type: 'stream', source: 'Stub Backup', streamType: 'video', language: 'sub', url: `${origin}/test-video.webm` },
      { type: 'done' },
    ].map((line) => JSON.stringify(line)).join('\n') + '\n';
    res.writeHead(200, { ...CORS, 'Content-Type': 'application/x-ndjson' });
    res.end(lines);
    return;
  }

  if (path === '/__stub/ping') return send(res, 200, { ok: true });
  if (path === '/__stub/reset') {
    // Both TV projects pair at once in parallel, so resetting one test must not drop the other's pending device or token-scoped state.
    const devices = state.devices;
    const continueWatchingByToken = state.continueWatchingByToken;
    const chatByToken = state.chatByToken;
    const e2eeTokens = state.e2eeTokens;
    state = {
      favorites: initialFavorites(),
      recent: initialRecent(),
      continueWatching: [],
      continueWatchingByToken,
      chatByToken,
      e2eeTokens,
      delays: {},
      hits: [],
      devices,
    };
    return send(res, 200, { ok: true });
  }
  if (path === '/__stub/delay') {
    const body = await readBody(req);
    state.delays = { ...state.delays, ...(body.delays || {}) };
    return send(res, 200, { delays: state.delays });
  }
  if (path === '/__stub/favorites') {
    const body = await readBody(req);
    state.favorites = body.favorites || [];
    return send(res, 200, { ok: true });
  }
  if (path === '/__stub/continue-watching') {
    const body = await readBody(req);
    if (body.token) {
      if (body.items == null) state.continueWatchingByToken.delete(body.token);
      else state.continueWatchingByToken.set(body.token, body.items);
    } else {
      state.continueWatching = body.items || [];
    }
    return send(res, 200, { ok: true });
  }
  if (path === '/__stub/chat' && req.method === 'POST') {
    const body = await readBody(req);
    if (body.token) {
      if (body.available) {
        state.chatByToken.set(body.token, {
          available: true,
          greetings: Array.isArray(body.greetings) ? body.greetings : [],
        });
      } else {
        state.chatByToken.delete(body.token);
      }
    }
    return send(res, 200, { ok: true });
  }
  if (path === '/__stub/e2ee' && req.method === 'POST') {
    const body = await readBody(req);
    const enabled = body.enabled !== false;
    if (body.token) {
      if (enabled) state.e2eeTokens.add(body.token);
      else state.e2eeTokens.delete(body.token);
    }
    return send(res, 200, { ok: true });
  }

  const delay = state.delays[path];
  if (delay) await sleep(delay);

  if (path === '/trending') return send(res, 200, { success: true, animes: fixtures.anime });
  if (path === '/trending/shows') return send(res, 200, { success: true, shows: fixtures.shows });
  if (path === '/trending/movies') return send(res, 200, { success: true, movies: fixtures.movies });
  if (path === '/trending/manga') return send(res, 200, { success: true, manga: fixtures.manga });
  if (path === '/recommendations') return send(res, 200, { recommendations: fixtures.recs, based_on: { top_genres: [] } });
  if (path === '/notices') return send(res, 200, { notices: [] });
  if (path === '/config') return send(res, 200, { demo_mode: false, music_enabled: false });
  if (path === '/health') return send(res, 200, { status: 'healthy', mode: 'ONLINE' });
  if (path === '/chat/status') {
    const entry = state.chatByToken.get(authToken(req));
    if (entry?.available) return send(res, 200, { available: true, greetings: entry.greetings || [] });
    return send(res, 200, { available: false });
  }
  if (path === '/chat' && req.method === 'POST') {
    const body = await readBody(req);
    const message = body.message || '';
    const lines = [
      { type: 'start', conversation_id: 1 },
      { type: 'delta', text: `Lumi heard: ${message}` },
      { type: 'done', actions: [] },
    ].map((line) => JSON.stringify(line)).join('\n') + '\n';
    res.writeHead(200, { ...CORS, 'Content-Type': 'application/x-ndjson' });
    res.end(lines);
    return;
  }
  if (path === '/account/keys' && req.method === 'GET') {
    if (state.e2eeTokens.has(authToken(req))) {
      return send(res, 200, { key: { key_id: 'stub-key' }, methods: ['password'] });
    }
    return send(res, 200, { key: null });
  }
  if (path === '/messages/rooms' && req.method === 'GET') {
    return send(res, 200, {
      rooms: [
        {
          id: 1,
          kind: 'direct',
          name: null,
          members: [
            { handle: 'raymond', username: 'raymond', avatar_url: null },
            { handle: 'ami', username: 'ami', avatar_url: null },
          ],
          unread: 0,
          last_message: initialRoomMessage,
        },
      ],
    });
  }
  if (path === '/messages/rooms/1/messages' && req.method === 'GET') {
    const after = Number(params.get('after') || 0);
    return send(res, 200, { messages: after >= 1 ? [] : [initialRoomMessage] });
  }
  if (path === '/messages/rooms/1/messages' && req.method === 'POST') {
    await readBody(req);
    const id = nextMessageId;
    nextMessageId += 1;
    return send(res, 200, {
      id,
      created_at: new Date().toISOString(),
      mine: true,
      sender: { handle: 'raymond', username: 'raymond' },
    });
  }
  if (path === '/messages/rooms/1/keys' && req.method === 'GET') {
    return send(res, 200, {
      members: [
        { handle: 'raymond', username: 'raymond', key_id: 'stub-key', public_key: STUB_PUBLIC_KEY },
        { handle: 'ami', username: 'ami', key_id: 'stub-key', public_key: STUB_PUBLIC_KEY },
      ],
    });
  }
  if (path === '/messages/rooms/1/read' && req.method === 'POST') {
    await readBody(req);
    return send(res, 200, { success: true });
  }
  if (path === '/messages/unread') return send(res, 200, { count: 0 });
  if (path === '/messages/new') return send(res, 200, { messages: [], latest_id: 0 });
  if (path === '/account/me') {
    return send(res, 200, { username: 'raymond', handle: 'raymond', is_admin: false, music_enabled: false, preferences: {} });
  }
  if (path === '/account/favorites' && req.method === 'GET') return send(res, 200, { favorites: state.favorites });
  if (path === '/account/favorites' && req.method === 'DELETE') {
    state.favorites = state.favorites.filter((row) => !matchFavorite(row, params));
    return send(res, 200, { success: true });
  }
  if (path === '/account/favorites' && req.method === 'POST') {
    const body = await readBody(req);
    state.favorites.push({
      list_name: body.list_name || 'favorites',
      anilist_id: body.anilist_id ?? null,
      tmdb_id: body.tmdb_id ?? null,
      media_type: body.media_type ?? null,
      title: body.title,
      poster: body.poster || '',
      added_at: new Date().toISOString(),
    });
    return send(res, 200, { success: true });
  }
  if (path === '/account/watchlists') return send(res, 200, { watchlists: [] });
  if (path === '/account/continue-watching') {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const items = token && state.continueWatchingByToken.has(token)
      ? state.continueWatchingByToken.get(token)
      : state.continueWatching;
    return send(res, 200, { items });
  }
  if (path === '/account/recent') return send(res, 200, { items: state.recent });
  if (path === '/account/progress' && req.method === 'GET') {
    return send(res, 200, { progress: state.recent.map((item) => ({ item_key: item.item_key })) });
  }
  if (path === '/account/progress' && req.method === 'DELETE') {
    state.recent = state.recent.filter((item) => item.item_key !== params.get('item_key'));
    return send(res, 200, { success: true });
  }
  if (path === '/app/release') return send(res, 404, { success: false, error: 'No release configured' });
  if (path === '/changelog') return send(res, 200, { entries: [] });
  if (path === '/auth/email/login' && req.method === 'POST') {
    await readBody(req);
    return send(res, 200, { session_token: 'stub-email-token' });
  }
  if (path === '/auth/device/start' && req.method === 'POST') {
    await readBody(req);
    const id = state.devices.size + 1;
    const deviceCode = `stub-device-${id}`;
    const userCode = `PAIR-${String(1000 + id)}`;
    state.devices.set(deviceCode, { deviceCode, userCode, status: 'pending' });
    return send(res, 200, {
      device_code: deviceCode,
      user_code: userCode,
      expires_in: 600,
      interval: 3,
      verification_uri: 'http://127.0.0.1:5173/pair',
      verification_uri_complete: `http://127.0.0.1:5173/pair?code=${userCode}`,
    });
  }
  if (path === '/auth/device/token' && req.method === 'POST') {
    const body = await readBody(req);
    const entry = state.devices.get(body.device_code);
    if (!entry || entry.status === 'expired' || entry.status === 'used') {
      return send(res, 410, { success: false, error: 'Pairing code expired' });
    }
    if (entry.status === 'approved') {
      entry.status = 'used';
      return send(res, 200, {
        status: 'approved',
        session_token: 'stub-paired-token',
        expires_at: '2027-01-01T00:00:00Z',
        user: { user_id: 1, label: 'raymond', email: 'raymond@example.com', public_key: null, username: 'raymond' },
      });
    }
    return send(res, 200, { status: 'pending' });
  }
  if (path === '/auth/device/approve' && req.method === 'POST') {
    if (!req.headers.authorization) {
      return send(res, 401, { success: false, error: 'Unauthorized' });
    }
    const body = await readBody(req);
    const entry = [...state.devices.values()].find((item) => item.userCode === body.user_code);
    if (!entry) return send(res, 404, { success: false, error: 'Pairing code not found' });
    if (entry.status !== 'pending') return send(res, 409, { success: false, error: 'Code already used' });
    entry.status = 'approved';
    return send(res, 200, { status: 'approved' });
  }
  if (path.startsWith('/search/')) {
    const key = path.slice('/search/'.length);
    const pool = fixtures[key === 'shows' ? 'shows' : key] || [];
    const terms = (params.get('query_name') || '').toLowerCase().split(/\s+/).filter(Boolean);
    const suggestions = pool.filter((item) => terms.every((term) => item.title.toLowerCase().includes(term))).slice(0, 8);
    return send(res, 200, { suggestions });
  }
  if (path.startsWith('/seasons/')) {
    const anilistId = Number(path.slice('/seasons/'.length));
    const i = anilistId - 1000;
    return send(res, 200, {
      success: true,
      title: `Anime ${String(i).padStart(2, '0')}`,
      total_seasons: 1,
      extras: [],
      seasons: [{ anilist_id: anilistId, season_number: 1, tmdb_id: 5000 + i, tmdb_season: 1, episode_count: 4 }],
    });
  }
  if (path.startsWith('/overview/')) {
    const anilistId = Number(path.slice('/overview/'.length));
    const i = anilistId - 1000;
    return send(res, 200, {
      anilist_id: anilistId,
      title: `Anime ${String(i).padStart(2, '0')}`,
      description: 'A stub synopsis for keyboard tests.',
      poster: '',
      backdrop: '',
      status: 'FINISHED',
      genres: ['Action'],
      total_seasons: 1,
      seasons: [{ season_number: 1, tmdb_id: 5000 + i, tmdb_season: 1, episode_count: 4 }],
      extras: [],
    });
  }
  if (path.startsWith('/info/')) {
    const tmdbId = Number(path.slice('/info/'.length));
    return send(res, 200, {
      episodes_list: Array.from({ length: 4 }, (_, index) => ({
        episode_number: index + 1,
        title: `Episode ${index + 1}`,
        overview: `Stub episode ${index + 1} of ${tmdbId}.`,
        air_date: '2026-12-01',
      })),
    });
  }

  console.error(`[stub] unmatched ${req.method} ${url.pathname}${url.search}`);
  return send(res, 200, { success: true });
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  state.hits.push({ method: req.method, path: url.pathname });
  try {
    await route(req, res, url);
  } catch (error) {
    console.error('[stub] error', error);
    send(res, 500, { error: 'stub failure' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[stub] listening on ${PORT}`);
});
