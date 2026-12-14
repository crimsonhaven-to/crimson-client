import { describe, expect, it } from 'vitest';
import { preferNativeHls } from './playbackMode';

const base = {
  isHls: true,
  iosApp: true,
  nativeHlsSupported: true,
  hasLoader: false,
  canPlayDirect: true,
};

describe('preferNativeHls', () => {
  it('uses native HLS in the iOS app so AirPlay can send the video', () => {
    expect(preferNativeHls(base)).toBe(true);
  });

  it('keeps hls.js where the browser cannot play HLS natively', () => {
    expect(preferNativeHls({ ...base, nativeHlsSupported: false })).toBe(false);
  });

  it('keeps hls.js for Live TV and offline loaders', () => {
    expect(preferNativeHls({ ...base, hasLoader: true })).toBe(false);
  });

  it('leaves every other platform and non-HLS source alone', () => {
    expect(preferNativeHls({ ...base, iosApp: false })).toBe(false);
    expect(preferNativeHls({ ...base, isHls: false })).toBe(false);
  });

  it('needs the app side that bypasses the media proxy', () => {
    expect(preferNativeHls({ ...base, canPlayDirect: false })).toBe(false);
  });
});
