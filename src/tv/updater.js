import { API_BASE_URL } from '../api/config';

export const UPDATE_INITIAL_DELAY_MS = 15_000;
export const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const DISMISSED_UPDATE_KEY = 'crimson:tv-update-dismissed';

function versionParts(value) {
  const core = String(value ?? '').trim().replace(/^v/i, '').split('-')[0];
  return core.split('.').map((part) => {
    const number = Number.parseInt(part, 10);
    return Number.isFinite(number) ? number : 0;
  });
}

export function isNewerVersion(candidate, current) {
  if (!String(candidate ?? '').trim() || !String(current ?? '').trim()) return false;
  const next = versionParts(candidate);
  const now = versionParts(current);
  const length = Math.max(next.length, now.length);
  for (let index = 0; index < length; index += 1) {
    const left = next[index] ?? 0;
    const right = now[index] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}

export function findTvUpdate(release, currentVersion) {
  const version = String(release?.version ?? '').trim();
  if (!version || !isNewerVersion(version, currentVersion)) return null;
  const files = Array.isArray(release?.files) ? release.files : [];
  const file = files.find((entry) => entry?.platform === 'androidtv' && entry?.url);
  if (!file) return null;
  const url = /^https?:\/\//i.test(file.url) ? file.url : `${API_BASE_URL}${file.url}`;
  return {
    version,
    url,
    name: file.name ?? `crimson-haven-tv-${version}.apk`,
    size: file.size ?? null,
  };
}

export function readDismissedVersion() {
  try {
    return localStorage.getItem(DISMISSED_UPDATE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberDismissedVersion(version) {
  try {
    localStorage.setItem(DISMISSED_UPDATE_KEY, version);
  } catch {
    // Private browsing can refuse storage. The next check may prompt again.
  }
}

export function downloadPercent(details) {
  const total = Number(details?.total);
  const bytes = Number(details?.bytes);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(bytes) || bytes < 0) return null;
  return Math.max(0, Math.min(100, Math.round((bytes / total) * 100)));
}
