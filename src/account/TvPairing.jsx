import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { AlertCircle, Mail, RefreshCw, Smartphone, Tv } from 'lucide-react';
import { setAuthStorage } from '../api/client';
import {
  buildDeviceName,
  buildVerificationUrl,
  clampPollIntervalMs,
  createPairingPoller,
  displayVerificationUri,
  formatCountdown,
  formatUserCode,
  remainingSeconds,
  resolveExpiresAt,
  startDevicePairing,
} from './pairing';

const QR_QUIET_ZONE = 4;

function buildQrSvgData(value) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const paths = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        paths.push(`M${col},${row}h1v1h-1z`);
      }
    }
  }
  return { count, d: paths.join('') };
}

function QrSvg({ value, label }) {
  const { count, d } = useMemo(() => buildQrSvgData(value), [value]);
  const size = count + QR_QUIET_ZONE * 2;
  return (
    <svg
      viewBox={`${-QR_QUIET_ZONE} ${-QR_QUIET_ZONE} ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="w-full h-full block"
    >
      <rect x={-QR_QUIET_ZONE} y={-QR_QUIET_ZONE} width={size} height={size} fill="#ffffff" />
      <path d={d} fill="#100409" />
    </svg>
  );
}

export default function TvPairing({ onUseEmail }) {
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState('loading'); // 'loading' | 'ready' | 'expired' | 'error'
  const [session, setSession] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startError, setStartError] = useState(null);
  const [pollWarning, setPollWarning] = useState(null);

  useEffect(() => {
    let alive = true;
    let poller = null;
    const controller = new AbortController();

    startDevicePairing({ deviceName: buildDeviceName(), signal: controller.signal })
      .then((data) => {
        if (!alive) return;
        const expiresAt = resolveExpiresAt(data);
        const intervalMs = clampPollIntervalMs(data.interval);
        const userCode = formatUserCode(data.user_code);
        const verificationUrl = buildVerificationUrl(data);
        const displayUri = displayVerificationUri(data);
        const nextSession = {
          deviceCode: data.device_code,
          userCode,
          verificationUrl,
          displayUri,
          intervalMs,
          expiresAt,
        };
        setSession(nextSession);
        setSecondsLeft(remainingSeconds(expiresAt));
        setStartError(null);
        setPollWarning(null);
        setPhase('ready');

        poller = createPairingPoller({
          deviceCode: data.device_code,
          intervalMs,
          expiresAt,
          onApproved: (result) => {
            if (!alive) return;
            // TV pairing issues a bearer session without a password or mnemonic secret.
            setAuthStorage(result.session_token, result.user?.public_key || null);
            navigate('/', { replace: true });
          },
          onExpired: () => {
            if (!alive) return;
            setPollWarning(null);
            setSecondsLeft(0);
            setPhase('expired');
          },
          onPending: () => {
            if (!alive) return;
            setPollWarning(null);
          },
          onError: (_err, consecutive) => {
            if (!alive) return;
            if (consecutive >= 2) {
              setPollWarning('Connection interrupted. Retrying automatically...');
            }
          },
        });
      })
      .catch((err) => {
        if (!alive || err?.name === 'AbortError') return;
        setStartError(err?.message || 'Could not start TV pairing.');
        setPhase('error');
      });

    return () => {
      alive = false;
      controller.abort();
      poller?.stop();
    };
  }, [attempt, navigate]);

  useEffect(() => {
    if (phase !== 'ready' || !session?.expiresAt) return undefined;
    const id = setInterval(() => {
      const left = remainingSeconds(session.expiresAt);
      setSecondsLeft(left);
      if (left <= 0) {
        setPollWarning(null);
        setPhase('expired');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, session?.expiresAt]);

  const restart = () => {
    setPhase('loading');
    setStartError(null);
    setPollWarning(null);
    setAttempt((n) => n + 1);
  };

  const needsRetry = phase === 'expired' || phase === 'error';

  return (
    <div className="gate-pair">
      <div className="gate-panel gate-pair-panel">
        <div className="gate-pair-grid">
          <div className="space-y-4 min-w-0">
            <div>
              <h1 className="font-black tracking-tighter text-crimson-50 uppercase">
                crimson<span className="text-crimson-500 font-light">haven</span>
              </h1>
              <p className="slashes flex items-center gap-3 font-display uppercase text-crimson-300 mt-2 text-xs tracking-[0.22em]">
                Pair this TV
              </p>
            </div>

            {phase === 'loading' && (
              <div className="flex items-center gap-3 py-6 text-crimson-300">
                <RefreshCw className="w-5 h-5 text-crimson-500 animate-spin shrink-0" />
                <span className="text-sm font-bold uppercase tracking-widest">Getting a pairing code...</span>
              </div>
            )}

            {phase === 'ready' && session && (
              <div className="space-y-4">
                <p className="text-sm text-crimson-200 leading-relaxed font-medium">
                  Scan the QR code on your phone, or open{' '}
                  <span className="text-crimson-50 font-bold break-all">{session.displayUri}</span>{' '}
                  and enter this code:
                </p>

                <div
                  className="px-5 py-4 bg-crimson-950/90 border border-crimson-500/40 rounded-2xl text-center shadow-inner"
                  aria-label={`Pairing code ${session.userCode}`}
                >
                  <span className="font-mono font-black text-3xl sm:text-4xl lg:text-5xl tracking-[0.22em] text-crimson-50 select-all">
                    {session.userCode}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-crimson-300 font-bold uppercase tracking-widest">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-crimson-500 animate-pulse" />
                    Waiting for phone approval
                  </span>
                  <span className="tabular-nums text-crimson-400">
                    Expires in {formatCountdown(secondsLeft)}
                  </span>
                </div>

                {pollWarning && (
                  <p role="status" className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {pollWarning}
                  </p>
                )}
              </div>
            )}

            {phase === 'expired' && (
              <div className="space-y-2 py-2" role="status">
                <div className="flex items-center gap-2.5 text-crimson-400">
                  <Tv className="w-5 h-5 text-crimson-500 shrink-0" />
                  <h2 className="display-heading text-xl text-crimson-50">Code expired</h2>
                </div>
                <p className="text-sm text-crimson-300 font-medium leading-relaxed">
                  That pairing code is no longer valid. Get a new code to sign in from your phone.
                </p>
              </div>
            )}

            {phase === 'error' && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-crimson-500/5 border border-crimson-500/20 text-crimson-300 flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 text-crimson-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-black uppercase tracking-widest text-crimson-50">Pairing unavailable</p>
                  <p className="text-xs font-medium leading-relaxed">{startError}</p>
                </div>
              </div>
            )}

            <div
              key={needsRetry ? 'retry' : 'active'}
              data-tv-row="pair-actions"
              className="flex flex-wrap items-center gap-3 pt-2"
            >
              {needsRetry && (
                <button
                  type="button"
                  onClick={restart}
                  data-tv-default
                  data-tv-id="pair-refresh"
                  className="action inline-flex items-center justify-center gap-2.5 px-6 py-3.5"
                >
                  <RefreshCw className="w-4 h-4" /> Get a new code
                </button>
              )}

              <button
                type="button"
                onClick={onUseEmail}
                data-tv-default={!needsRetry ? '' : undefined}
                data-tv-id="pair-email-fallback"
                className={
                  needsRetry
                    ? 'inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-crimson-950/60 border border-crimson-800/70 text-crimson-200 hover:text-white hover:border-crimson-500 text-xs font-black uppercase tracking-widest transition-colors'
                    : 'action inline-flex items-center justify-center gap-2.5 px-6 py-3.5'
                }
              >
                <Mail className="w-4 h-4" /> Sign in with email instead
              </button>
            </div>
          </div>

          {phase === 'ready' && session && (
            <div className="gate-pair-qr">
              <div className="gate-pair-qr-box rounded-2xl overflow-hidden shadow-2xl border border-crimson-500/30">
                <QrSvg value={session.verificationUrl} label={`QR code for ${session.verificationUrl}`} />
              </div>
              <p className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-crimson-300 mt-3 text-center">
                <Smartphone className="w-4 h-4 text-crimson-500 shrink-0" />
                Scan to approve
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
