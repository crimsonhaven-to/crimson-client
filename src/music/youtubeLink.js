// YouTube mixes and radios have no fixed end, so the UI asks how many songs to take
// before asking the server to read them.
export const YOUTUBE_LIMIT_MIN = 1;
export const YOUTUBE_LIMIT_MAX = 50;
export const YOUTUBE_LIMIT_DEFAULT = 25;

function isYoutubeHost(hostname) {
  const host = hostname.toLowerCase();
  return (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host.endsWith('.youtu.be')
  );
}

export function isGeneratedYoutubeLink(link) {
  if (typeof link !== 'string') return false;
  const trimmed = link.trim();
  if (!trimmed) return false;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (!isYoutubeHost(url.hostname)) return false;

  const list = url.searchParams.get('list') || '';
  if (list.startsWith('RD')) return true;
  return url.searchParams.get('start_radio') === '1';
}

export function parseYoutubeLimit(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n >= YOUTUBE_LIMIT_MIN && n <= YOUTUBE_LIMIT_MAX ? n : null;
}
