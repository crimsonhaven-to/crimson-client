import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, ShieldCheck, Tv } from 'lucide-react';
import PageHeading from '../shell/PageHeading';
import { useTitle } from '../useTitle';
import { useProfile } from './profile';
import { approveDeviceCode, formatUserCode, isCompleteUserCode } from './pairing';

function initialCodeFromUrl(searchParams) {
  const fromRouter = searchParams.get('code');
  if (fromRouter) return formatUserCode(fromRouter);
  if (typeof window !== 'undefined') {
    const fromWindow = new URLSearchParams(window.location.search).get('code');
    if (fromWindow) return formatUserCode(fromWindow);
  }
  return '';
}

export default function PairDevice() {
  useTitle('Pair a TV');
  const [searchParams] = useSearchParams();
  const profile = useProfile();

  const [code, setCode] = useState(() => initialCodeFromUrl(searchParams));
  const [prefilled] = useState(() => isCompleteUserCode(initialCodeFromUrl(searchParams)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [approvedCode, setApprovedCode] = useState(null);
  const submittingRef = useRef(false);

  const ready = isCompleteUserCode(code);
  const accountLabel = profile?.username || profile?.email || null;

  const handleChange = (e) => {
    setCode(formatUserCode(e.target.value));
    if (error) setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || !ready) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    const formatted = formatUserCode(code);
    try {
      await approveDeviceCode(formatted);
      setApprovedCode(formatted);
    } catch (err) {
      setError(err?.message || 'Could not pair this TV. Try again in a moment.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const resetForAnother = () => {
    setApprovedCode(null);
    setCode('');
    setError(null);
  };

  return (
    <div className="max-w-lg w-full mx-auto md:px-6 py-8 sm:py-12 space-y-8 my-auto">
      <PageHeading
        icon={Tv}
        title="Pair a"
        accent="TV"
        subtitle="Confirm the code shown on your television"
        className="border-b border-crimson-900/30 pb-8"
      />

      {approvedCode ? (
        <div
          role="status"
          className="preference-panel space-y-6 relative overflow-hidden text-center"
        >
          <div className="mx-auto w-14 h-14 rounded-3xl bg-green-500/10 border border-green-500/30 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          </div>
          <div className="space-y-2">
            <h2 className="display-heading text-2xl text-crimson-50">TV paired</h2>
            <p className="text-xs text-crimson-300 font-medium leading-relaxed max-w-sm mx-auto">
              Code <span className="font-mono font-bold text-crimson-50">{approvedCode}</span> has been approved.
              Your TV will sign in to this account automatically within a few seconds.
            </p>
          </div>
          <div data-tv-row="pair-done-actions" className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              to="/"
              data-tv-default
              data-tv-id="pair-go-home"
              className="action flex-1 inline-flex items-center justify-center gap-2 py-4 px-5"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Haven
            </Link>
            <Link
              to="/account"
              data-tv-id="pair-go-account"
              className="flex-1 inline-flex items-center justify-center gap-2 py-4 px-5 rounded-2xl bg-crimson-950/50 border border-crimson-900/60 text-crimson-200 hover:text-white hover:border-crimson-500 text-xs font-black uppercase tracking-widest transition-colors"
            >
              Account
            </Link>
          </div>
          <button
            type="button"
            onClick={resetForAnother}
            className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 hover:text-crimson-200 transition-colors"
          >
            Pair another TV
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="preference-panel space-y-6 relative overflow-hidden">
          <div className="flex items-start gap-4 p-4 rounded-2xl bg-crimson-500/5 border border-crimson-500/20">
            <ShieldCheck className="w-5 h-5 text-crimson-500 shrink-0 mt-0.5" />
            <p className="text-xs text-crimson-300 font-medium leading-relaxed">
              Confirming this code signs the TV in to{' '}
              {accountLabel ? (
                <span className="text-crimson-50 font-bold">{accountLabel}</span>
              ) : (
                'your account'
              )}
              . Only approve codes shown on a TV you control. You can sign it out anytime from your Account page.
            </p>
          </div>

          <div className="space-y-2.5">
            <label
              htmlFor="pair-code"
              className="block text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400"
            >
              TV Pairing Code
            </label>
            <input
              id="pair-code"
              name="code"
              type="text"
              value={code}
              onChange={handleChange}
              placeholder="ABCD-EFGH"
              maxLength={9}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="one-time-code"
              spellCheck={false}
              aria-describedby="pair-code-hint"
              aria-invalid={Boolean(error)}
              data-tv-default={!prefilled ? '' : undefined}
              data-tv-id="pair-code-input"
              className="w-full px-5 py-4 rounded-2xl bg-[var(--canvas)] border border-[var(--edge)] text-center font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-crimson-50 placeholder:text-crimson-400/40 focus:outline-none focus:border-crimson-500 transition-colors uppercase"
            />
            <p id="pair-code-hint" className="text-xs text-crimson-400 font-medium">
              Enter the 8-character code displayed on your TV screen.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-crimson-500/5 border border-crimson-500/25 text-crimson-300 flex items-start gap-3"
            >
              <AlertCircle className="w-4 h-4 text-crimson-500 shrink-0 mt-0.5" />
              <span className="text-xs font-bold leading-relaxed">{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !ready}
            data-tv-default={prefilled ? '' : undefined}
            data-tv-id="pair-submit"
            className="action w-full flex items-center justify-center gap-3 py-4"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Pairing...
              </>
            ) : (
              <>
                <Tv className="w-4 h-4" /> Pair TV
              </>
            )}
          </button>

          <div className="text-center pt-1">
            <Link
              to="/account"
              className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 hover:text-crimson-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Account
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
