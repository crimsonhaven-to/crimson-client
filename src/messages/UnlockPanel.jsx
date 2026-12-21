// Shown instead of the chats while this device cannot open them: on first use
// it makes the member's key, otherwise it unlocks the one they have.
import { useState } from 'react';
import { KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';

import SecretFields from '../account/SecretFields';
import { SECRET_INPUT_CLASS, useSecret } from '../account/useSecret';
import { createKey, unlock } from '../e2ee/keyring';

export default function UnlockPanel({ profile, e2ee }) {
  const secret = useSecret(profile);
  const hasKey = Boolean(e2ee.server?.key);
  const methods = e2ee.server?.methods || [];
  const [recoveryCode, setRecoveryCode] = useState('');
  const [startOver, setStartOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Its own wrap is gone (a password reset), so something else has to open the
  // key first; the password then gets a new wrap.
  const needsRecovery = hasKey && !methods.includes(secret.method);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const secrets = { ...(await secret.secrets()), ...(recoveryCode.trim() ? { recoveryCode: recoveryCode.trim() } : {}) };
      await (startOver ? createKey : unlock)(secrets);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md mx-auto bg-crimson-950/40 border border-crimson-900/50 rounded-3xl p-6 sm:p-8 space-y-5">
      <div className="flex items-center gap-3 text-crimson-500">
        {hasKey ? <Lock className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
        <h2 className="text-lg font-black text-crimson-50">
          {hasKey ? 'Unlock your messages' : 'Set up encrypted messages'}
        </h2>
      </div>
      <p className="text-sm text-crimson-300 leading-relaxed">
        Messages are end-to-end encrypted: only the people in a chat can read them, not even this server.
        {hasKey
          ? ' Confirm it is you to unlock them on this device.'
          : ' Confirm it is you to make your key. It never leaves your devices unencrypted.'}
      </p>

      <SecretFields secret={secret} profile={profile} />

      {needsRecovery && !startOver && (
        <div className="space-y-2">
          <p className="text-xs text-amber-300 leading-relaxed">
            Your {secret.method === 'password' ? 'password' : '12 words'} cannot open your key on its own yet
            {secret.method === 'password' ? ' (it was reset)' : ''}. Add your recovery code once, and it will from then on.
          </p>
          <input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="XXXX-XXXX-XXXX-…"
            aria-label="Recovery code" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            className={`${SECRET_INPUT_CLASS} font-mono tracking-wider`} />
        </div>
      )}

      {startOver && (
        <p className="text-xs text-amber-300 leading-relaxed">
          A new key cannot open anything sent to the old one: those messages will show as unreadable, for good.
          Everything sent from now on works as usual.
        </p>
      )}

      {error && <p className="text-xs font-bold text-amber-400">{error}</p>}

      <button type="submit" disabled={busy || !secret.filled}
        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-crimson-600 hover:bg-crimson-500 disabled:bg-crimson-900/50 text-white text-[11px] font-black uppercase tracking-widest">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
        {startOver ? 'Make a new key' : hasKey ? 'Unlock' : 'Set up'}
      </button>

      {hasKey && (
        <button type="button" onClick={() => { setStartOver(!startOver); setError(null); }}
          className="w-full text-center text-[11px] font-black uppercase tracking-widest text-crimson-500 hover:text-crimson-300">
          {startOver ? 'Back to unlocking' : 'Lost every way in? Start over with a new key'}
        </button>
      )}
    </form>
  );
}
