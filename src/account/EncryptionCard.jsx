// The account's message key: whether this device has it unlocked, its
// security code, what can unlock it, and the recovery code that rescues it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, KeyRound, Loader2, Lock } from 'lucide-react';

import { securityCode } from '../e2ee/crypto';
import { createRecoveryCode, useE2ee } from '../e2ee/keyring';
import SecretFields from './SecretFields';
import { useSecret } from './useSecret';

const METHOD_LABELS = { mnemonic: '12 words', password: 'Password', recovery: 'Recovery code' };
const BUTTON = 'w-full py-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/60 text-crimson-300 hover:text-white hover:border-crimson-600 text-[11px] font-black uppercase tracking-widest transition-all disabled:opacity-50 flex items-center justify-center gap-3';

function RecoveryCode({ profile, replacing }) {
  const secret = useSecret(profile);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const make = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setCode(await createRecoveryCode(await secret.secrets()));
      secret.clear();
      setAsking(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (code) {
    return (
      <div className="space-y-3 p-5 rounded-2xl border border-dashed border-crimson-500/40 bg-crimson-950/60">
        <p className="text-xs text-crimson-300 leading-relaxed">
          Write this down or keep it in a password manager. It is shown once, and it is the only thing that unlocks
          your messages if you forget your password. Any older recovery code no longer works.
        </p>
        <p className="font-mono text-lg text-crimson-50 tracking-wider break-all select-all">{code}</p>
        <div className="flex gap-2">
          <button onClick={() => { navigator.clipboard.writeText(code); setCopied(true); }} className={BUTTON}>
            {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={() => setCode(null)} className={BUTTON}>I saved it</button>
        </div>
      </div>
    );
  }

  if (!asking) {
    return (
      <button onClick={() => setAsking(true)} className={BUTTON}>
        <KeyRound className="w-4 h-4" /> {replacing ? 'Replace recovery code' : 'Create a recovery code'}
      </button>
    );
  }

  return (
    <form onSubmit={make} className="space-y-3">
      <SecretFields secret={secret} profile={profile} />
      {error && <p className="text-xs font-bold text-amber-400">{error}</p>}
      <button type="submit" disabled={busy || !secret.filled} className={BUTTON}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Show my recovery code
      </button>
    </form>
  );
}

export default function EncryptionCard({ profile }) {
  const e2ee = useE2ee();
  const methods = e2ee.server?.methods || [];
  const key = e2ee.server?.key;

  return (
    <div className="bg-crimson-950/30 backdrop-blur-xl border border-crimson-900/40 p-8 sm:p-10 rounded-3xl space-y-6 shadow-2xl">
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-crimson-500">
          <Lock className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">Encrypted messages</h3>
        </div>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
          Your chats are end-to-end encrypted with a key only your devices can open. The server keeps it locked
          under your password, your 12 words and your recovery code, and can open none of them.
        </p>
      </div>

      {e2ee.status === 'checking' && <Loader2 className="w-5 h-5 text-crimson-500 animate-spin" />}
      {e2ee.status === 'unsupported' && (
        <p className="text-xs text-amber-300">This browser is too old for encrypted messages. Update it to chat.</p>
      )}
      {e2ee.status === 'locked' && (
        <Link to="/messages" className={BUTTON}>
          <Lock className="w-4 h-4" /> {key ? 'Unlock on this device' : 'Set up encrypted messages'}
        </Link>
      )}

      {e2ee.status === 'ready' && key && (
        <div className="space-y-5">
          <div className="space-y-1">
            <p className="text-[11px] text-crimson-400 font-black uppercase tracking-[0.2em]">Your security code</p>
            <p className="font-mono text-crimson-100 tracking-wider">{securityCode(key.key_id)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {['mnemonic', 'password', 'recovery'].filter((m) => methods.includes(m)).map((m) => (
              <span key={m} className="px-3 py-1.5 rounded-xl bg-crimson-500/10 border border-crimson-500/30 text-[11px] font-black uppercase tracking-widest text-crimson-300">
                Unlocks with {METHOD_LABELS[m]}
              </span>
            ))}
          </div>
          {!methods.includes('recovery') && profile?.has_password && (
            <p className="text-xs text-amber-300 leading-relaxed">
              A password reset cannot unlock your messages, by design. Without a recovery code, a forgotten password
              means losing every message you already have.
            </p>
          )}
          <RecoveryCode profile={profile} replacing={methods.includes('recovery')} />
        </div>
      )}
    </div>
  );
}
