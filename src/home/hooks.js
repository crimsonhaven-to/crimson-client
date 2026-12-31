import { useEffect, useState } from 'react';
import { apiFetch, useSessionToken } from '../api/client';
import { memGet, memSet } from '../api/memCache';

export function useRecommendations(limit = 24) {
  const sessionToken = useSessionToken();
  // Keyed per session so switching accounts in one tab never shows the previous
  // user's picks.
  const key = sessionToken ? `recommendations:${sessionToken}` : null;
  const [recommendations, setRecommendations] = useState(() => (key && memGet(key)?.recs) || []);
  const [basedOn, setBasedOn] = useState(() => (key && memGet(key)?.basedOn) || null);
  const [loading, setLoading] = useState(() => !(key && memGet(key)));

  useEffect(() => {
    if (!key) { setRecommendations([]); setBasedOn(null); setLoading(false); return; }
    const cached = memGet(key);
    if (cached) { setRecommendations(cached.recs); setBasedOn(cached.basedOn); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    apiFetch(`/recommendations?limit=${limit}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data) return;
        const recs = data.recommendations || [];
        const based = data.based_on || null;
        setRecommendations(recs);
        setBasedOn(based);
        memSet(key, { recs, basedOn: based });
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [key, limit]);

  return { recommendations, basedOn, loading };
}

export function useContinueWatching(enabled = false) {
  const sessionToken = useSessionToken();
  const [loaded, setLoaded] = useState({ token: null, items: [] });

  useEffect(() => {
    if (!enabled || !sessionToken) return undefined;
    let cancelled = false;
    apiFetch('/account/continue-watching')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setLoaded({ token: sessionToken, items: data.items || [] });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, sessionToken]);

  return { items: enabled && sessionToken && loaded.token === sessionToken ? loaded.items : [] };
}

const catalogues = [
  ['local', 'local'],
  ['anime', 'anime'],
  ['shows', 'show'],
  ['movies', 'movie'],
  ['manga', 'manga'],
];

export function useUnifiedSearch(query) {
  const [response, setResponse] = useState(null);

  useEffect(() => {
    if (query.length < 3) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      // Preserve catalogue priority even when a slow provider answers last.
      const groups = new Array(catalogues.length);
      let pending = groups.length;
      catalogues.forEach(async ([path, kind], index) => {
        const data = await apiFetch(`/search/${path}?query_name=${encodeURIComponent(query)}`, { signal })
          .then(r => r.ok ? r.json() : null)
          .catch(() => null);
        if (signal.aborted) return;
        groups[index] = (data?.suggestions || []).map(item => ({ ...item, kind }));
        pending -= 1;
        setResponse({ query, results: groups.flat(), searching: pending > 0 });
      });
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  return response?.query === query ? response : { results: [], searching: query.length >= 3 };
}
