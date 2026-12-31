import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, ShieldAlert } from 'lucide-react';

import { apiFetch } from '../api/client';
import { formatBytes } from '../formatBytes';
import Dialog from '../library/Dialog';
import { TvUpdateContext } from './TvUpdateContext';
import { isTvMode } from './mode';
import {
  downloadPercent,
  findTvUpdate,
  readDismissedVersion,
  rememberDismissedVersion,
  UPDATE_INITIAL_DELAY_MS,
  UPDATE_INTERVAL_MS,
} from './updater';

const ACTIVE_STATES = new Set(['starting', 'downloading', 'verifying', 'installing']);
const CANCELLABLE_STATES = new Set(['starting', 'downloading', 'verifying']);
const KNOWN_STATES = new Set(['starting', 'downloading', 'verifying', 'installing', 'installed', 'failed', 'cancelled']);

function updateBridge() {
  return window.CrimsonNative?.tv?.update ?? null;
}


function UpdateProgress({ details }) {
  const percent = downloadPercent(details);
  return (
    <div className="space-y-2" aria-live="polite">
      <div
        className="h-2.5 rounded-full bg-crimson-900 overflow-hidden"
        role="progressbar"
        aria-label="Update download progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <div
          className={`h-full rounded-full bg-crimson-400 transition-[width] duration-300 ${percent == null ? 'w-1/3 animate-pulse' : ''}`}
          style={percent == null ? undefined : { width: `${percent}%` }}
        />
      </div>
      <p className="text-xs font-bold text-crimson-400">
        {Number(details.bytes) > 0 ? formatBytes(Number(details.bytes)) : 'Starting download'}
        {Number(details.total) > 0 ? ` of ${formatBytes(Number(details.total))}` : ''}
        {percent == null ? '' : ` · ${percent}%`}
      </p>
    </div>
  );
}

function primaryButton(extra = '') {
  return `inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-crimson-600 hover:bg-crimson-500 text-white text-[11px] font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 ${extra}`;
}

function secondaryButton(extra = '') {
  return `inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-crimson-900/50 hover:bg-crimson-800 border border-crimson-800 text-crimson-300 text-[11px] font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 ${extra}`;
}

function UpdateDialog({ update, phase, details, permissionPending, onDismiss, onInstall, onCancel, onOpenSettings, onPermissionRetry }) {
  const version = details?.version || update.version;
  const busy = ACTIVE_STATES.has(phase);
  const dialogUpdate = update;
  const phaseState = permissionPending ? 'permission' : phase;
  const titles = {
    ready: 'Update Ready',
    cancelled: 'Update Cancelled',
    starting: 'Downloading Update',
    downloading: 'Downloading Update',
    verifying: 'Verifying Update',
    installing: 'Installing Update',
    installed: 'Update Installed',
    failed: 'Update Failed',
    permission: 'Allow App Installs',
  };
  const icons = {
    installed: CheckCircle2,
    failed: AlertTriangle,
    permission: ShieldAlert,
  };
  const Icon = icons[phaseState] ?? Download;
  const closable = !busy && phaseState !== 'permission';

  return (
    <Dialog
      icon={Icon}
      title={titles[phaseState] ?? 'Update Ready'}
      subtitle={version ? `Version ${version}` : undefined}
      onClose={closable ? onDismiss : undefined}
    >
      {phaseState === 'ready' && (
        <>
          <p className="text-sm text-crimson-300 leading-relaxed">
            Version {version} is ready for this TV. Your login and downloads stay right where they are.
          </p>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button
              type="button"
              className={primaryButton()}
              data-tv-id="tv-update-install"
              data-tv-default
              onClick={() => onInstall(dialogUpdate)}
            >
              <Download className="w-4 h-4" /> Install Update
            </button>
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-later" onClick={onDismiss}>
              Later
            </button>
          </div>
        </>
      )}

      {phaseState === 'cancelled' && (
        <>
          <p className="text-sm text-crimson-300 leading-relaxed">
            The download was cancelled. Version {version} is still ready whenever you want it.
          </p>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button
              type="button"
              className={primaryButton()}
              data-tv-id="tv-update-install"
              data-tv-default
              onClick={() => onInstall(dialogUpdate)}
            >
              <Download className="w-4 h-4" /> Try Again
            </button>
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-close" onClick={onDismiss}>
              Close
            </button>
          </div>
        </>
      )}

      {phaseState === 'starting' && (
        <>
          <div className="flex items-center gap-3 text-sm text-crimson-300">
            <Loader2 className="w-4 h-4 animate-spin text-crimson-400" />
            Preparing the update package...
          </div>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-cancel" data-tv-default onClick={onCancel}>
              Cancel
            </button>
          </div>
        </>
      )}

      {phaseState === 'downloading' && (
        <>
          <UpdateProgress details={details} />
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-cancel" data-tv-default onClick={onCancel}>
              Cancel Download
            </button>
          </div>
        </>
      )}

      {phaseState === 'verifying' && (
        <>
          <div className="flex items-center gap-3 text-sm text-crimson-300">
            <Loader2 className="w-4 h-4 animate-spin text-crimson-400" />
            Checking the package and its signature before installation.
          </div>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-cancel" data-tv-default onClick={onCancel}>
              Cancel
            </button>
          </div>
        </>
      )}

      {phaseState === 'installing' && (
        <div className="flex items-center gap-3 text-sm text-crimson-300">
          <Loader2 className="w-4 h-4 animate-spin text-crimson-400" />
          Confirm the update in the Android installer using your remote.
        </div>
      )}

      {phaseState === 'installed' && (
        <>
          <p className="text-sm text-crimson-300 leading-relaxed">
            Version {version} is installed. Crimson Haven may restart to finish.
          </p>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button type="button" className={primaryButton()} data-tv-id="tv-update-close" data-tv-default onClick={onDismiss}>
              Close
            </button>
          </div>
        </>
      )}

      {phaseState === 'failed' && (
        <>
          <p className="text-sm text-crimson-300 leading-relaxed" role="alert">
            {details?.error || 'The update could not be installed. Check the connection and try again.'}
          </p>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button
              type="button"
              className={primaryButton()}
              data-tv-id="tv-update-retry"
              data-tv-default
              onClick={() => onInstall(dialogUpdate)}
            >
              Try Again
            </button>
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-close" onClick={onDismiss}>
              Close
            </button>
          </div>
        </>
      )}

      {phaseState === 'permission' && (
        <>
          <p className="text-sm text-crimson-300 leading-relaxed">
            Android must allow Crimson Haven to install updates on this TV. Enable it in the system settings, then
            come back here. The update continues on its own when you return.
          </p>
          <div className="flex flex-col gap-2.5" data-tv-row="tv-update-actions">
            <button
              type="button"
              className={primaryButton()}
              data-tv-id="tv-update-open-settings"
              data-tv-default
              onClick={onOpenSettings}
            >
              Open Settings
            </button>
            <button
              type="button"
              className={secondaryButton()}
              data-tv-id="tv-update-permission-retry"
              onClick={onPermissionRetry}
            >
              Try Again
            </button>
            <button type="button" className={secondaryButton()} data-tv-id="tv-update-close" onClick={onDismiss}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

export function TvUpdateProvider({ children }) {
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [available, setAvailable] = useState(null);
  const [status, setStatus] = useState(null);
  const [permissionPending, setPermissionPending] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const mountedRef = useRef(true);
  const checkingRef = useRef(false);
  const lastCheckRef = useRef(0);
  const bridge = updateBridge();
  const enabled = typeof window !== 'undefined' && isTvMode() && typeof bridge?.install === 'function';
  const appVersion = typeof window !== 'undefined' ? String(window.CrimsonNative?.appVersion ?? '') : '';

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const checkForUpdates = useCallback(async ({ manual = false } = {}) => {
    if (!enabled || !appVersion || checkingRef.current) return null;
    checkingRef.current = true;
    setChecking(true);
    setCheckError(null);
    try {
      const response = await apiFetch('/app/release');
      if (!response.ok) throw new Error(`Could not check for updates (HTTP ${response.status}).`);
      const release = await response.json();
      const found = findTvUpdate(release, appVersion);
      if (!mountedRef.current) return found;
      lastCheckRef.current = Date.now();
      setCheckedAt(lastCheckRef.current);
      setAvailable(found);
      setStatus((current) => (
        current && found && current.version && current.version !== found.version && !ACTIVE_STATES.has(current.state)
          ? null
          : current
      ));
      if (found && (manual || readDismissedVersion() !== found.version)) setPromptOpen(true);
      if (!found && manual) setPromptOpen(false);
      return found;
    } catch (error) {
      if (mountedRef.current) setCheckError(error?.message || 'Could not check for updates.');
      return null;
    } finally {
      checkingRef.current = false;
      if (mountedRef.current) setChecking(false);
    }
  }, [appVersion, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    lastCheckRef.current = Date.now();
    const first = setTimeout(() => { checkForUpdates(); }, UPDATE_INITIAL_DELAY_MS);
    const repeat = setInterval(() => { checkForUpdates(); }, UPDATE_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheckRef.current >= UPDATE_INTERVAL_MS) checkForUpdates();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(repeat);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkForUpdates, enabled]);

  const handleProgress = useCallback((details) => {
    if (!details || typeof details.state !== 'string' || !KNOWN_STATES.has(details.state)) return;
    if (!mountedRef.current) return;
    setStatus(details);
    if (ACTIVE_STATES.has(details.state) || details.state === 'failed' || details.state === 'cancelled' || details.state === 'installed') {
      setPromptOpen(true);
    }
    if (!ACTIVE_STATES.has(details.state)) setPermissionPending(false);
  }, []);

  useEffect(() => {
    if (!enabled || typeof bridge?.onProgress !== 'function') return undefined;
    const off = bridge.onProgress(handleProgress);
    Promise.resolve(bridge.status?.())
      .then((current) => {
        if (!mountedRef.current || !current) return;
        if (ACTIVE_STATES.has(current.state)) {
          setStatus(current);
          setPromptOpen(true);
          setPermissionPending(false);
        }
      })
      .catch(() => {});
    return () => {
      if (typeof off === 'function') off();
    };
  }, [bridge, enabled, handleProgress]);

  const installUpdate = useCallback(async (target = available, { openSettings = true } = {}) => {
    if (!enabled || typeof bridge?.install !== 'function' || !target?.url) return false;
    if (status && ACTIVE_STATES.has(status.state)) {
      setPromptOpen(true);
      return true;
    }
    setCheckError(null);
    setPromptOpen(true);
    setPermissionPending(false);
    setStatus({ state: 'starting', bytes: 0, total: 0, error: null, version: target.version });
    try {
      const result = await bridge.install(target.url, target.version);
      if (!mountedRef.current) return Boolean(result?.started);
      if (result?.started) return true;
      if (result?.needsPermission) {
        setStatus(null);
        setPermissionPending(true);
        if (openSettings && typeof bridge.permission === 'function') {
          try { await bridge.permission(); } catch { /* The retry button still works. */ }
        }
        return false;
      }
      throw new Error('The update did not start.');
    } catch (error) {
      if (mountedRef.current) {
        setStatus({
          state: 'failed',
          bytes: 0,
          total: 0,
          error: error?.message || 'Could not start the update.',
          version: target.version,
        });
      }
      return false;
    }
  }, [available, bridge, enabled, status]);

  useEffect(() => {
    if (!permissionPending || !available) return undefined;
    const retry = () => {
      if (document.visibilityState === 'hidden') return;
      installUpdate(available, { openSettings: false });
    };
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [available, installUpdate, permissionPending]);

  const openPrompt = useCallback(() => {
    if (available || (status && status.version)) setPromptOpen(true);
  }, [available, status]);

  const dismissPrompt = useCallback(() => {
    if (status && ACTIVE_STATES.has(status.state)) return;
    const version = available?.version || status?.version;
    if (version) rememberDismissedVersion(version);
    setPermissionPending(false);
    setPromptOpen(false);
  }, [available, status]);

  const cancelUpdate = useCallback(async () => {
    if (typeof bridge?.cancel !== 'function' || !status || !CANCELLABLE_STATES.has(status.state)) return;
    try {
      await bridge.cancel();
    } catch {
      if (mountedRef.current) {
        setStatus((current) => ({
          ...(current ?? {}),
          state: 'failed',
          error: 'Could not cancel the download. Try again in a moment.',
        }));
      }
    }
  }, [bridge, status]);

  const openPermissionSettings = useCallback(async () => {
    if (typeof bridge?.permission !== 'function') return;
    try { await bridge.permission(); } catch { /* The user can try again from the dialog. */ }
  }, [bridge]);

  const value = useMemo(() => ({
    enabled,
    appVersion,
    checking,
    checkError,
    checkedAt,
    available,
    status,
    permissionPending,
    promptOpen,
    checkForUpdates,
    installUpdate,
    openPrompt,
    dismissPrompt,
    cancelUpdate,
    openPermissionSettings,
  }), [
    appVersion,
    available,
    cancelUpdate,
    checkError,
    checkForUpdates,
    checkedAt,
    checking,
    dismissPrompt,
    enabled,
    installUpdate,
    openPermissionSettings,
    openPrompt,
    permissionPending,
    promptOpen,
    status,
  ]);

  const dialogUpdate = available ?? (status?.version ? { version: status.version } : null);
  const dialogPhase = status?.state ?? 'ready';

  return (
    <TvUpdateContext.Provider value={value}>
      {children}
      {enabled && promptOpen && dialogUpdate && (
        <UpdateDialog
          update={dialogUpdate}
          phase={dialogPhase}
          details={status}
          permissionPending={permissionPending}
          onDismiss={dismissPrompt}
          onInstall={installUpdate}
          onCancel={cancelUpdate}
          onOpenSettings={openPermissionSettings}
          onPermissionRetry={() => installUpdate(available)}
        />
      )}
    </TvUpdateContext.Provider>
  );
}

