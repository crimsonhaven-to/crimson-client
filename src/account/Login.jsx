import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Mail, Lock, KeyRound, LogIn, UserPlus, RefreshCw, AlertCircle,
  CheckCircle2, MailCheck, ArrowLeft, Ticket, Eye, EyeOff, Key, Copy, Tv,
} from 'lucide-react';
import Halo from '../shell/Halo';
import { useThemedAsset } from './theme';
import './login.css';
import { useAuth } from './useAuth';
import { useTitle } from '../useTitle';
import { usePublicConfig } from '../api/client';
import { useTvEnabled } from '../tv';
import TvPairing from './TvPairing';
import { postLoginDestination } from './pairing';

function Field({ icon: Icon, children }) {
  return (
    <div className="relative flex items-center">
      <Icon className="absolute left-5 w-4 h-4 text-crimson-400 pointer-events-none" />
      {children}
    </div>
  );
}

const inputCls = 'gate-input py-4 pl-12 pr-4';
const primaryBtn = 'action flex w-full items-center justify-center gap-3 py-4';

// modes: 'login' | 'register' | 'forgot' | 'mnemonic'
const LoginWall = () => {
  const {
    emailLogin, emailRegister, requestPasswordReset, resendVerification,
    login, registerMnemonic, createNewMnemonic,
    loading, error, setError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const tv = useTvEnabled();
  const afterLogin = postLoginDestination(location);
  const returningToPair = location.pathname === '/pair';
  const [useEmailOnTv, setUseEmailOnTv] = useState(() => returningToPair);
  useTitle(tv && !useEmailOnTv ? 'Pair This TV' : 'Enter the Haven');
  // Demo instances bypass the invite gate server-side, so the invite field goes entirely.
  const { demo_mode: demoMode } = usePublicConfig();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invite, setInvite] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [awaitingVerify, setAwaitingVerify] = useState(false);
  const [mnemonic, setMnemonic] = useState('');
  const [genMnemonic, setGenMnemonic] = useState('');
  const [mnemonicView, setMnemonicView] = useState('signin');
  const [copied, setCopied] = useState(false);

  const switchMode = (next) => {
    setError && setError(null);
    setNotice(null);
    setAwaitingVerify(false);
    if (next === 'mnemonic') setMnemonicView('signin');
    setMode(next);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const res = await emailLogin(email.trim(), password);
    if (res.ok) navigate(afterLogin);
    else if (res.needsVerification) setAwaitingVerify(true);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (password !== confirm) {
      setError && setError('Passwords do not match');
      return;
    }
    const res = await emailRegister(email.trim(), password, invite.trim());
    if (res.ok) {
      // Demo auto-verifies + returns a session: land straight in the app instead of
      // the "check your inbox" interstitial.
      if (res.session || res.requiresVerification === false) {
        navigate(afterLogin);
      } else {
        setAwaitingVerify(true);
        setNotice(res.message || 'Account created. Check your email to verify.');
      }
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setPending(true);
    setNotice(null);
    const res = await requestPasswordReset(email.trim());
    setPending(false);
    setNotice(res.message || 'If that account exists, a reset link is on its way.');
  };

  const handleResend = async () => {
    setPending(true);
    const res = await resendVerification(email.trim());
    setPending(false);
    setNotice(res.message || 'Verification link sent.');
  };

  const handleMnemonicLogin = async (e) => {
    e.preventDefault();
    if (await login(mnemonic.trim())) navigate(afterLogin);
  };

  const handleGenerateIdentity = async () => {
    setError && setError(null);
    setGenMnemonic(await createNewMnemonic());
    setMnemonicView('create');
  };

  const handleMnemonicRegister = async (e) => {
    e.preventDefault();
    if (await registerMnemonic(genMnemonic.trim(), invite.trim())) navigate(afterLogin);
  };

  const copyMnemonic = () => {
    navigator.clipboard.writeText(genMnemonic);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const busy = loading || pending;

  if (tv && !useEmailOnTv) {
    return (
      <TvPairing
        onUseEmail={() => {
          setError && setError(null);
          setUseEmailOnTv(true);
        }}
      />
    );
  }

  if (awaitingVerify) {
    return (
      <Shell subtitle="One step away from the dark network">
        <div className="space-y-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-3xl bg-crimson-500/10 border border-crimson-500/30 flex items-center justify-center">
            <MailCheck className="w-8 h-8 text-crimson-500" />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-black text-crimson-50 uppercase tracking-tighter">Verify your email</h3>
            <p className="text-xs text-crimson-400 leading-relaxed font-medium">
              We sent a confirmation link to <span className="text-crimson-400 font-bold break-all">{email}</span>.
              Click it to activate your account, then sign in.
            </p>
          </div>
          {notice && <Banner kind="ok" text={notice} />}
          <div className="space-y-3">
            <button onClick={handleResend} disabled={busy} className={primaryBtn}>
              {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : <>Resend Link <Mail className="w-4 h-4" /></>}
            </button>
            <button
              onClick={() => switchMode('login')}
              className="w-full text-center text-[11px] text-crimson-400 hover:text-crimson-200 transition-colors font-black uppercase tracking-[0.2em]"
            >
              Back to sign in
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  if (mode === 'forgot') {
    return (
      <Shell subtitle="Recover access to your sanctuary">
        <form onSubmit={handleForgot} className="space-y-6">
          <h3 className="text-lg font-black text-crimson-50 uppercase tracking-tighter text-center">Reset Password</h3>
          <Field icon={Mail}>
            <input type="email" required aria-label="Email address" placeholder="Email address" value={email}
              onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" data-tv-default />
          </Field>
          {error && <Banner kind="err" text={error} />}
          {notice && <Banner kind="ok" text={notice} />}
          <button type="submit" disabled={busy || !email.trim()} className={primaryBtn}>
            {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : <>Send Reset Link <KeyRound className="w-4 h-4" /></>}
          </button>
          <button type="button" onClick={() => switchMode('login')}
            className="w-full flex items-center justify-center gap-2 text-[11px] text-crimson-400 hover:text-crimson-200 transition-colors font-black uppercase tracking-[0.2em]">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
          </button>
        </form>
      </Shell>
    );
  }

  const isRegister = mode === 'register';
  const isMnemonic = mode === 'mnemonic';
  return (
    <Shell subtitle="Members only">
      <div className="gate-tabs grid grid-cols-3 mb-6">
        {[['login', 'Sign In'], ['register', 'Register'], ['mnemonic', 'Mnemonic']].map(([key, label]) => (
          <button key={key} onClick={() => switchMode(key)}
            aria-pressed={mode === key}>
            {label}
          </button>
        ))}
      </div>

      {returningToPair && (
        <div className="mb-6">
          <Banner kind="ok" text="Sign in to confirm pairing your TV." />
        </div>
      )}

      {demoMode && (
        <div className="mb-6">
          <Banner kind="ok" text="Demo instance: open signup, no streaming sources, and all accounts reset nightly." />
        </div>
      )}

      {/* Sign-in needs no invite; creating a new identity is invite-gated like email registration. */}
      {isMnemonic ? (
        mnemonicView === 'signin' ? (
          <form onSubmit={handleMnemonicLogin} className="space-y-5">
            <p className="text-xs text-crimson-400 leading-relaxed font-medium text-center">
              Paste your 12-word mnemonic to sign in. No email, no password. Your
              key never leaves this device.
            </p>
            <textarea required placeholder="word1 word2 word3 …" value={mnemonic}
              onChange={(e) => setMnemonic(e.target.value)}
              className={inputCls.replace('py-4 pl-12 pr-4', 'p-4') + ' h-28 resize-none font-mono leading-relaxed'} />

            {error && <Banner kind="err" text={error} />}

            <button type="submit" disabled={busy || !mnemonic.trim()} className={primaryBtn}>
              {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : <>Sign In <Key className="w-4 h-4" /></>}
            </button>

            <button type="button" onClick={handleGenerateIdentity}
              className="w-full text-center text-[11px] text-crimson-400 hover:text-crimson-200 transition-colors font-black uppercase tracking-[0.2em]">
              No mnemonic yet? Create a new identity
            </button>
          </form>
        ) : (
          <form onSubmit={handleMnemonicRegister} className="space-y-5">
            <div className="space-y-3">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-500">Your new mnemonic</p>
              <div className="p-5 bg-crimson-950/80 border border-crimson-900/60 rounded-2xl text-crimson-100 font-mono text-sm leading-relaxed break-words select-all shadow-inner">
                {genMnemonic}
              </div>
              <button type="button" onClick={copyMnemonic}
                className="w-full flex items-center justify-center gap-2 py-3 bg-crimson-900/20 hover:bg-crimson-900/40 text-crimson-100 rounded-2xl transition-all text-[11px] font-black uppercase tracking-widest border border-crimson-800/50">
                {copied ? <><CheckCircle2 className="w-4 h-4 text-green-500" /> Copied</> : <><Copy className="w-4 h-4" /> Copy mnemonic</>}
              </button>
              <p className="text-[11px] text-crimson-400 leading-relaxed font-medium">
                Save these 12 words somewhere safe. They are the <span className="text-crimson-400 font-bold">only</span> way
                back into this account. We never store them; lose them and the account is gone forever.
              </p>
            </div>

            {!demoMode && (
              <Field icon={Ticket}>
                <input type="text" required placeholder="Invite code" value={invite}
                  onChange={(e) => setInvite(e.target.value)} className={inputCls} />
              </Field>
            )}

            {error && <Banner kind="err" text={error} />}

            <button type="submit" disabled={busy || !genMnemonic.trim() || (!demoMode && !invite.trim())} className={primaryBtn}>
              {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : <>Create Account <UserPlus className="w-4 h-4" /></>}
            </button>

            <button type="button" onClick={() => switchMode('mnemonic')}
              className="w-full flex items-center justify-center gap-2 text-[11px] text-crimson-400 hover:text-crimson-200 transition-colors font-black uppercase tracking-[0.2em]">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to mnemonic sign in
            </button>
          </form>
        )
      ) : (
      <form onSubmit={isRegister ? handleRegister : handleLogin} className="space-y-5">
        <Field icon={Mail}>
          <input type="email" required aria-label="Email address" placeholder="Email address" value={email}
            onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="email" data-tv-default />
        </Field>

        <Field icon={Lock}>
          <input type={showPw ? 'text' : 'password'} required aria-label="Password" placeholder="Password" value={password}
            onChange={(e) => setPassword(e.target.value)} className={inputCls + ' !pr-12'}
            autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={8} />
          <button type="button" onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? 'Hide password' : 'Show password'}
            className="absolute right-1 p-3 text-crimson-400 hover:text-crimson-200 transition-colors">
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </Field>

        {isRegister && (
          <>
            <Field icon={Lock}>
              <input type={showPw ? 'text' : 'password'} required placeholder="Confirm password" value={confirm}
                onChange={(e) => setConfirm(e.target.value)} className={inputCls} autoComplete="new-password" minLength={8} />
            </Field>
            {!demoMode && (
              <Field icon={Ticket}>
                <input type="text" required placeholder="Invite code" value={invite}
                  onChange={(e) => setInvite(e.target.value)} className={inputCls} />
              </Field>
            )}
          </>
        )}

        {error && <Banner kind="err" text={error} />}
        {notice && <Banner kind="ok" text={notice} />}

        <button type="submit"
          disabled={busy || !email.trim() || !password || (isRegister && (!confirm || (!demoMode && !invite.trim())))}
          className={primaryBtn}>
          {busy ? <RefreshCw className="w-5 h-5 animate-spin" /> : (
            isRegister ? <>Create Account <UserPlus className="w-4 h-4" /></> : <>Sign In <LogIn className="w-4 h-4" /></>
          )}
        </button>
      </form>
      )}

      {(mode === 'login' || tv) && (
        <div className="mt-8 flex flex-col items-center gap-4 text-center text-[11px] font-black uppercase tracking-[0.2em]">
          {mode === 'login' && (
            <button type="button" onClick={() => switchMode('forgot')} className="text-crimson-400 hover:text-crimson-200 transition-colors">
              Forgot password?
            </button>
          )}
          {tv && (
            <button
              type="button"
              onClick={() => {
                setError && setError(null);
                setUseEmailOnTv(false);
              }}
              data-tv-id="login-pair-back"
              className="inline-flex items-center justify-center gap-2 text-crimson-300 hover:text-white transition-colors"
            >
              <Tv className="w-3.5 h-3.5" /> Pair with a phone instead
            </button>
          )}
        </div>
      )}
    </Shell>
  );
};

function Banner({ kind, text }) {
  const ok = kind === 'ok';
  return (
    <div className={`p-4 rounded-2xl text-[11px] font-black uppercase tracking-widest flex items-center gap-3 shadow-xl duration-300 ${
 ok ? 'bg-green-500/5 border border-green-500/20 text-green-300'
         : 'bg-crimson-500/5 border border-crimson-500/20 text-crimson-400'
    }`}>
      {ok ? <CheckCircle2 className="w-4 h-4 shrink-0 text-green-500" /> : <AlertCircle className="w-4 h-4 shrink-0 text-crimson-500" />}
      <span className="leading-relaxed normal-case tracking-normal font-bold">{text}</span>
    </div>
  );
}

export function Shell({ subtitle, children }) {
  const portrait = useThemedAsset('lumi_nobackground');
  return (
    <div className="gate">
      <div className="gate-art" aria-hidden="true">
        <Halo />
        <img src={portrait} alt="" fetchPriority="high" />
      </div>
      <div className="gate-panel">
        <h1 className="font-black tracking-tighter text-crimson-50 uppercase">
          crimson<span className="text-crimson-500 font-light">haven</span>
        </h1>
        <p className="slashes flex items-center gap-3 font-display uppercase text-crimson-300">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export default LoginWall;
