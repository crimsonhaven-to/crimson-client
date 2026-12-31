import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildDeviceName,
  buildVerificationUrl,
  clampPollIntervalMs,
  createPairingPoller,
  displayVerificationUri,
  formatCountdown,
  formatUserCode,
  isCompleteUserCode,
  normalizeUserCode,
  pairingErrorMessage,
  pollDeviceToken,
  postLoginDestination,
  remainingSeconds,
  resolveExpiresAt,
  startDevicePairing,
} from './pairing';

afterEach(() => {
  vi.useRealTimers();
});

describe('user code normalization and formatting', () => {
  it('strips non-alphanumerics, uppercases, and limits to 8 characters', () => {
    expect(normalizeUserCode('abcd-efgh')).toBe('ABCDEFGH');
    expect(normalizeUserCode('  ab cd 12 34 56 ')).toBe('ABCD1234');
    expect(normalizeUserCode('a!b@c#')).toBe('ABC');
    expect(normalizeUserCode('')).toBe('');
    expect(normalizeUserCode(null)).toBe('');
  });

  it('formats codes as XXXX-XXXX once past 4 characters', () => {
    expect(formatUserCode('')).toBe('');
    expect(formatUserCode('abcd')).toBe('ABCD');
    expect(formatUserCode('abcde')).toBe('ABCD-E');
    expect(formatUserCode('abcd efgh')).toBe('ABCD-EFGH');
    expect(formatUserCode('abcd-efgh-ijkl')).toBe('ABCD-EFGH');
    expect(formatUserCode('ABCD-')).toBe('ABCD');
  });

  it('detects complete 8-character codes', () => {
    expect(isCompleteUserCode('ABCD-EFGH')).toBe(true);
    expect(isCompleteUserCode('abcdefgh')).toBe(true);
    expect(isCompleteUserCode('ABCD-EFG')).toBe(false);
    expect(isCompleteUserCode('')).toBe(false);
  });
});

describe('device name and timing helpers', () => {
  it('builds a device name with optional clipped appVersion', () => {
    expect(buildDeviceName(null)).toBe('Crimson TV');
    expect(buildDeviceName({})).toBe('Crimson TV');
    expect(buildDeviceName({ appVersion: '1.4.2' })).toBe('Crimson TV 1.4.2');
    const long = buildDeviceName({ appVersion: 'v'.repeat(100) });
    expect(long.length).toBeLessThanOrEqual(64);
    expect(long.startsWith('Crimson TV ')).toBe(true);
  });

  it('enforces minimum 3 s and default 5 s polling intervals', () => {
    expect(clampPollIntervalMs(undefined)).toBe(5000);
    expect(clampPollIntervalMs(null)).toBe(5000);
    expect(clampPollIntervalMs(0)).toBe(5000);
    expect(clampPollIntervalMs(-4)).toBe(5000);
    expect(clampPollIntervalMs(1)).toBe(3000);
    expect(clampPollIntervalMs(3)).toBe(3000);
    expect(clampPollIntervalMs(7)).toBe(7000);
  });

  it('resolves expiry from expires_at or expires_in and formats countdowns', () => {
    const now = Date.UTC(2026, 11, 31, 12, 0, 0);
    expect(resolveExpiresAt({ expires_at: '2026-12-31T12:10:00Z' }, now)).toBe(now + 600_000);
    expect(resolveExpiresAt({ expires_in: 300 }, now)).toBe(now + 300_000);
    expect(resolveExpiresAt({}, now)).toBe(now + 600_000);

    expect(remainingSeconds(now + 65_100, now)).toBe(66);
    expect(remainingSeconds(now - 1000, now)).toBe(0);
    expect(formatCountdown(595)).toBe('9:55');
    expect(formatCountdown(5)).toBe('0:05');
    expect(formatCountdown(0)).toBe('0:00');
  });
});

describe('verification URL and return route helpers', () => {
  it('prefers verification_uri_complete and falls back cleanly', () => {
    expect(buildVerificationUrl({
      verification_uri_complete: 'https://crimsonhaven.to/pair?code=ABCD-EFGH',
      verification_uri: 'https://crimsonhaven.to/pair',
      user_code: 'ABCD-EFGH',
    })).toBe('https://crimsonhaven.to/pair?code=ABCD-EFGH');

    expect(buildVerificationUrl({
      verification_uri: 'https://crimsonhaven.to/pair',
      user_code: 'abcdefgh',
    })).toBe('https://crimsonhaven.to/pair?code=ABCD-EFGH');

    expect(buildVerificationUrl({ user_code: 'ABCD-EFGH' }, 'https://demo.crimsonhaven.to'))
      .toBe('https://demo.crimsonhaven.to/pair?code=ABCD-EFGH');
  });

  it('strips scheme and trailing slash for couch display', () => {
    expect(displayVerificationUri({ verification_uri: 'https://crimsonhaven.to/pair/' }))
      .toBe('crimsonhaven.to/pair');
    expect(displayVerificationUri({ verification_uri_complete: 'https://crimsonhaven.to/pair?code=ABCD-EFGH' }))
      .toBe('crimsonhaven.to/pair');
    expect(displayVerificationUri({}, 'https://crimsonhaven.to'))
      .toBe('crimsonhaven.to/pair');
  });

  it('only preserves /pair return URLs after login', () => {
    expect(postLoginDestination({ pathname: '/pair', search: '?code=ABCD-EFGH' }))
      .toBe('/pair?code=ABCD-EFGH');
    expect(postLoginDestination({ pathname: '/pair', search: '' })).toBe('/pair');
    expect(postLoginDestination({ pathname: '/anime', search: '?page=2' })).toBe('/');
    expect(postLoginDestination({ pathname: '/', search: '' })).toBe('/');
    expect(postLoginDestination(null)).toBe('/');
  });

  it('uses server errors when present and falls back by status code', () => {
    expect(pairingErrorMessage(404, 'No pairing request for that code')).toBe('No pairing request for that code');
    expect(pairingErrorMessage(400, 'Request failed (400)')).toContain('8-character');
    expect(pairingErrorMessage(404, '')).toContain('not found');
    expect(pairingErrorMessage(409, '')).toContain('already used');
    expect(pairingErrorMessage(429, '')).toContain('Too many attempts');
  });
});

describe('API calls and polling controller', () => {
  it('starts pairing and polls token endpoints with expected payloads', async () => {
    const startFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ device_code: 'dev-1', user_code: 'ABCD-EFGH', interval: 5, expires_in: 600 }),
    });
    const started = await startDevicePairing({ deviceName: 'Crimson TV', fetchImpl: startFetch });
    expect(started.user_code).toBe('ABCD-EFGH');
    expect(JSON.parse(startFetch.mock.calls[0][1].body)).toEqual({ device_name: 'Crimson TV' });

    const expiredFetch = vi.fn().mockResolvedValue({ ok: false, status: 410, json: async () => ({}) });
    expect(await pollDeviceToken('dev-1', { fetchImpl: expiredFetch })).toEqual({ status: 'expired' });
  });

  it('polls without overlapping, recovers from transient errors, and stops on approval', async () => {
    vi.useFakeTimers();
    let inFlight = 0;
    let maxInFlight = 0;
    const responses = [
      () => Promise.resolve({ status: 'pending' }),
      () => Promise.reject(new Error('network blip')),
      () => Promise.resolve({ status: 'approved', session_token: 'tok-123', user: { public_key: 'pk-1' } }),
    ];
    let step = 0;
    const poll = vi.fn(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        return await responses[step++]();
      } finally {
        inFlight -= 1;
      }
    });

    const onApproved = vi.fn();
    const onExpired = vi.fn();
    const onError = vi.fn();
    const onPending = vi.fn();

    const poller = createPairingPoller({
      deviceCode: 'dev-1',
      intervalMs: 3000,
      expiresAt: Date.now() + 60_000,
      poll,
      onApproved,
      onExpired,
      onPending,
      onError,
    });

    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(1);
    expect(onPending).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 1);

    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(3);
    expect(onApproved).toHaveBeenCalledWith(expect.objectContaining({ session_token: 'tok-123' }));
    expect(maxInFlight).toBe(1);

    // No further polls after approval.
    await vi.advanceTimersByTimeAsync(15_000);
    expect(poll).toHaveBeenCalledTimes(3);
    expect(onExpired).not.toHaveBeenCalled();
    poller.stop();
  });

  it('stops polling when expired (410) or stopped manually', async () => {
    vi.useFakeTimers();
    const poll = vi.fn().mockResolvedValue({ status: 'expired' });
    const onExpired = vi.fn();

    createPairingPoller({
      deviceCode: 'dev-2',
      intervalMs: 3000,
      expiresAt: Date.now() + 60_000,
      poll,
      onExpired,
    });

    await vi.advanceTimersByTimeAsync(3000);
    expect(onExpired).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(poll).toHaveBeenCalledTimes(1);
  });
});
