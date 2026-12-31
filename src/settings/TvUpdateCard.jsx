import { AlertTriangle, CheckCircle2, Download, Loader2, RefreshCw } from 'lucide-react';

import { useTvEnabled } from '../tv';
import { useTvUpdate } from '../tv/TvUpdateContext';

const ACTIVE_STATES = new Set(['starting', 'downloading', 'verifying', 'installing']);

export default function TvUpdateCard() {
  const tv = useTvEnabled();
  const update = useTvUpdate();
  const appVersion = update.appVersion || (typeof window !== 'undefined' ? String(window.CrimsonNative?.appVersion ?? '') : '');

  if (!tv) return null;
  if (!update.enabled && !appVersion) return null;

  if (!update.enabled) {
    return (
      <div className="preference-panel space-y-4 relative overflow-hidden">
        <div className="space-y-3 relative z-10">
          <div className="flex items-center gap-3 text-crimson-500">
            <RefreshCw className="w-6 h-6" />
            <h3 className="display-heading text-lg text-crimson-50">Android TV App</h3>
          </div>
          <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
            Installed version <span className="text-crimson-300 font-bold">{appVersion}</span>. In-app updates are not
            available on this build.
          </p>
        </div>
      </div>
    );
  }

  const {
    checking,
    checkError,
    checkedAt,
    available,
    status,
    permissionPending,
    checkForUpdates,
    openPrompt,
  } = update;
  const busy = status && ACTIVE_STATES.has(status.state);
  const failed = status?.state === 'failed';
  const installed = status?.state === 'installed';
  const checkDisabled = checking || Boolean(busy);

  let summary;
  if (installed) {
    summary = `Version ${status.version || available?.version} is installed. Restart the app if the old version still shows.`;
  } else if (checking) {
    summary = 'Checking for updates...';
  } else if (checkError) {
    summary = checkError;
  } else if (available) {
    summary = `Version ${available.version} is ready to install.`;
  } else if (checkedAt) {
    summary = `Version ${appVersion} is the newest available.`;
  } else {
    summary = 'Updates are checked after launch and every 6 hours.';
  }

  return (
    <div className="preference-panel space-y-6 relative overflow-hidden">
      <div className="space-y-3 relative z-10">
        <div className="flex items-center gap-3 text-crimson-500">
          <RefreshCw className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">Android TV App</h3>
        </div>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
          Installed version <span className="text-crimson-300 font-bold">{appVersion}</span>. Updates download and
          install from inside the app, so there is no browser or file manager on the TV.
        </p>
        <p
          className={`text-xs font-bold leading-relaxed max-w-md flex items-start gap-2 ${
            checkError || failed ? 'text-amber-300' : installed || (checkedAt && !available) ? 'text-emerald-300' : 'text-crimson-300'
          }`}
          role={checkError || failed ? 'alert' : undefined}
        >
          {failed || checkError ? (
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          ) : installed || (checkedAt && !available) ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          ) : null}
          <span>{failed && status?.error ? status.error : summary}</span>
        </p>
      </div>
      <div className="relative z-10 flex flex-wrap gap-3" data-tv-row="tv-update-settings-actions">
        {busy && (
          <button
            type="button"
            onClick={openPrompt}
            className="px-7 py-4 rounded-2xl bg-crimson-600 hover:bg-crimson-500 text-white font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg"
            data-tv-id="tv-update-open"
          >
            <Loader2 className="w-4 h-4 animate-spin" /> Show Progress
          </button>
        )}
        {!busy && available && !installed && (
          <button
            type="button"
            onClick={openPrompt}
            className="px-7 py-4 rounded-2xl bg-crimson-600 hover:bg-crimson-500 text-white font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg"
            data-tv-id="tv-update-open"
          >
            {permissionPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {permissionPending ? 'Continue Update' : `Install ${available.version}`}
          </button>
        )}
        <button
          type="button"
          onClick={() => { if (!checkDisabled) checkForUpdates({ manual: true }); }}
          aria-disabled={checkDisabled || undefined}
          className={`px-7 py-4 rounded-2xl bg-crimson-900/50 hover:bg-crimson-800 border border-crimson-800 text-crimson-300 font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2 ${checkDisabled ? 'opacity-50' : ''}`}
          data-tv-id="tv-update-check"
        >
          {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {checking ? 'Checking' : 'Check for Updates'}
        </button>
      </div>
    </div>
  );
}
