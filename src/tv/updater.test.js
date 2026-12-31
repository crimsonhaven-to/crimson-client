import { describe, expect, it } from 'vitest';

import { downloadPercent, findTvUpdate, isNewerVersion } from './updater';

describe('tv updater helpers', () => {
  it('compares numeric release versions', () => {
    expect(isNewerVersion('0.4.27', '0.4.26')).toBe(true);
    expect(isNewerVersion('0.5.0', '0.4.99')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(true);
    expect(isNewerVersion('0.4.26', '0.4.26')).toBe(false);
    expect(isNewerVersion('0.4.9', '0.4.10')).toBe(false);
    expect(isNewerVersion('', '0.4.26')).toBe(false);
    expect(isNewerVersion('0.4.27', '')).toBe(false);
  });

  it('picks the Android TV APK from a release and resolves its signed path', () => {
    const release = {
      version: '0.4.27',
      files: [
        { platform: 'android', url: '/app/download/phone.apk', name: 'phone.apk' },
        { platform: 'androidtv', url: '/app/download/tv.apk', name: 'tv.apk', size: 1234 },
      ],
    };
    expect(findTvUpdate(release, '0.4.26')).toMatchObject({
      version: '0.4.27',
      name: 'tv.apk',
      size: 1234,
    });
    expect(findTvUpdate(release, '0.4.26').url).toMatch(/\/app\/download\/tv\.apk$/);
    expect(findTvUpdate(release, '0.4.27')).toBeNull();
    expect(findTvUpdate({ version: '0.5.0', files: [{ platform: 'windows', url: '/x.exe' }] }, '0.4.27')).toBeNull();
  });

  it('computes clamped download percentages', () => {
    expect(downloadPercent({ bytes: 25, total: 100 })).toBe(25);
    expect(downloadPercent({ bytes: 50, total: 0 })).toBeNull();
    expect(downloadPercent({ bytes: 200, total: 100 })).toBe(100);
    expect(downloadPercent({ bytes: -5, total: 100 })).toBeNull();
  });
});
