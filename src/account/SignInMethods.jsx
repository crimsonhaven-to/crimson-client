// How this account can sign in, and for a mnemonic account, linking an email
// and password so a lost mnemonic no longer means a lost account.
import { useState } from 'react';
import { Check, KeyRound, Loader2, Mail, MailCheck } from 'lucide-react';

import { apiJson } from '../api/client';
import { unlock } from '../e2ee/keyring';
import { useAuth } from './useAuth';
import { SECRET_INPUT_CLASS } from './useSecret';

const BUTTON = 'w-full py-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/60 text-crimson-300 hover:text-white hover:border-crimson-600 text-[11px] font-black uppercase tracking-widest transition-all disabled:opacity-50 flex items-center justify-center gap-3';

function Method({ icon: Icon, title, detail, ok }) {
  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl bg-crimson-950/40 border border-crimson-900/50">
      <Icon className="w-5 h-5 text-crimson-500 shrink-0" />
      <div className="min-w-0 flex-grow">
        <p className="text-sm font-black text-crimson-50">{title}</p>
        {detail && <p className="text-xs text-crimson-400 truncate">{detail}</p>}
      </div>
      {ok && <Check className="w-4 h-4 text-green-500 shrink-0" />}
    </div>
  );
}

function LinkEmailForm({ onLinked }) {
  const { mnemonicSecret, resendVerification } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mnemonic, setMnemonic] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    setError(null);
    try {
      const secret = await mnemonicSecret(mnemonic.trim());
      const proof = await secret.sign();
      const result = await apiJson('/account/email', { json: { email: email.trim(), password, ...proof } });
      // The new password should open messages too, so signing in by email later
      // does not ask for the 12 words. Linking stands even if this fails.
      await unlock({ mnemonic: secret, password }).catch((err) => console.warn('Password unlock not added:', err.message));
      setSent(result);
      onLinked();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-green-950/20 border border-green-800/40 text-xs text-green-200">
        <MailCheck className="w-5 h-5 shrink-0" />
        <div className="space-y-2">
          <p>
            {sent.requires_verification
              ? `Linked. Open the link we sent to ${sent.email} to finish; until then the address cannot sign in.`
              : `Linked. You can now sign in with ${sent.email}.`}
          </p>
          {sent.requires_verification && (
            <button type="button" onClick={() => resendVerification(sent.email)}
              className="font-black uppercase tracking-widest text-[10px] text-green-300 hover:text-white">
              Send the link again
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address"
        autoComplete="email" aria-label="Email address" required className={SECRET_INPUT_CLASS} />
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (8 or more characters)"
        autoComplete="new-password" aria-label="New password" minLength={8} maxLength={128} required className={SECRET_INPUT_CLASS} />
      <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="The password again"
        autoComplete="new-password" aria-label="Confirm password" required className={SECRET_INPUT_CLASS} />
      <p className="text-xs text-crimson-400 leading-relaxed">
        Sign for it with your 12 words. They never leave this device: only a signature does.
      </p>
      <textarea value={mnemonic} onChange={(e) => setMnemonic(e.target.value)} placeholder="word1 word2 word3…"
        aria-label="Your 12 words" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className={`${SECRET_INPUT_CLASS} h-24 resize-none`} />
      {error && <p className="text-xs font-bold text-amber-400">{error}</p>}
      <button type="submit" disabled={busy || !email.trim() || !password || !mnemonic.trim()} className={BUTTON}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Link email
      </button>
    </form>
  );
}

export default function SignInMethods({ profile }) {
  const [adding, setAdding] = useState(false);
  if (!profile) return null;
  const pending = profile.email && !profile.email_verified;
  const canLink = profile.has_mnemonic && (!profile.email || pending);
  const refresh = () => window.dispatchEvent(new Event('crimson-profile'));

  return (
    <div className="bg-crimson-950/30 backdrop-blur-xl border border-crimson-900/40 p-8 sm:p-10 rounded-3xl space-y-6 shadow-2xl">
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-crimson-500">
          <KeyRound className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">Ways to sign in</h3>
        </div>
        {profile.has_mnemonic && !profile.email && (
          <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
            Your 12 words are the only way in. Link an email and password as a second one, so losing the words does
            not mean losing the account.
          </p>
        )}
      </div>
      <div className="space-y-2">
        {profile.has_mnemonic && <Method icon={KeyRound} title="12-word mnemonic" ok />}
        {profile.email && (
          <Method icon={Mail} title="Email and password" ok={!pending}
            detail={pending ? `${profile.email}, waiting for you to open the verification link` : profile.email} />
        )}
      </div>
      {canLink && (adding
        ? <LinkEmailForm onLinked={refresh} />
        : (
          <button onClick={() => setAdding(true)} className={BUTTON}>
            <Mail className="w-4 h-4" /> {pending ? 'Use a different email' : 'Link an email'}
          </button>
        ))}
    </div>
  );
}
