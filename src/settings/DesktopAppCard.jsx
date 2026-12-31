import { useEffect, useState } from 'react';
import { Download, MonitorDown } from 'lucide-react';

import { API_BASE_URL } from '../api/config';
import { apiFetch, usePublicConfig } from '../api/client';
import { formatBytes } from '../formatBytes';
import { useTvEnabled } from '../tv';

const KIND_LABELS = {
  installer: 'Windows installer',
  appimage: 'Linux AppImage',
  deb: 'Debian, Ubuntu (.deb)',
  rpm: 'Fedora, openSUSE (.rpm)',
  dmg: 'macOS (.dmg)',
  apk: 'Android phone (.apk)',
  androidtv: 'Android TV (.apk)',
};

function platformOfThisDevice() {
  const ua = navigator.userAgent;
  if (/Android.*(TV|AFT)|GoogleTV/i.test(ua)) return 'androidtv';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macos';
  if (/Linux/i.test(ua) && !/Android/i.test(ua)) return 'linux';
  return null;
}

// Members only: the installers come through the backend, which signs each
// link for a day, so they never sit anywhere public.
export default function DesktopAppCard() {
  const tv = useTvEnabled();
  const { desktop_app: offered } = usePublicConfig();
  const [release, setRelease] = useState(null);

  useEffect(() => {
    if (tv || !offered || window.CrimsonNative) return;
    apiFetch('/app/release')
      .then((res) => (res.ok ? res.json() : null))
      .then(setRelease, () => {});
  }, [offered, tv]);

  if (tv || !release?.files?.length) return null;
  const mine = platformOfThisDevice();
  const files = [...release.files].sort((a, b) => (b.platform === mine) - (a.platform === mine));

  return (
    <div className="preference-panel space-y-6 relative overflow-hidden">
      <div className="space-y-3 relative z-10">
        <div className="flex items-center gap-3 text-crimson-500">
          <MonitorDown className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">The App</h3>
        </div>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
          Version {release.version}, for desktop, Android and Android TV. Every source works without the browser extension,
          and downloads become real files that are never evicted. The desktop app updates itself and needs no
          Discord helper.
        </p>
      </div>
      <ul className="relative z-10 space-y-2">
        {files.map((file) => (
          <li key={file.name}>
            <a
              href={`${API_BASE_URL}${file.url}`}
              className={`flex items-center gap-3 px-5 py-3 rounded-2xl border text-xs font-bold transition-colors ${
                file.platform === mine
                  ? 'bg-crimson-600 border-crimson-600 text-white hover:bg-crimson-500'
                  : 'bg-crimson-950/60 border-crimson-900/60 text-crimson-300 hover:border-crimson-600'
              }`}
            >
              <Download className="w-4 h-4 flex-shrink-0" />
              <span className="flex-grow">{KIND_LABELS[file.platform] || KIND_LABELS[file.kind] || file.name}</span>
              {file.size > 0 && <span className="opacity-70">{formatBytes(file.size)}</span>}
            </a>
          </li>
        ))}
      </ul>
      <p className="relative z-10 text-[11px] text-crimson-400 leading-relaxed font-medium max-w-md">
        The app is not code signed. Windows may warn on first start: choose <em>More info</em>, then{' '}
        <em>Run anyway</em>. On Android, allow installing from your browser when asked. On Android TV, install the TV APK and start it from the TV launcher.
      </p>
    </div>
  );
}
