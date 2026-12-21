import { SECRET_INPUT_CLASS } from './useSecret';

const TAB = 'flex-1 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-colors';

// A choice of method only when the account has both.
export default function SecretFields({ secret, profile }) {
  return (
    <div className="space-y-3">
      {profile?.has_password && profile?.has_mnemonic && (
        <div className="flex gap-2 p-1 rounded-2xl bg-crimson-950/60 border border-crimson-900/50">
          {[['password', 'Password'], ['mnemonic', '12 words']].map(([value, label]) => (
            <button key={value} type="button" onClick={() => secret.setMethod(value)}
              className={`${TAB} ${secret.method === value ? 'bg-crimson-600 text-white' : 'text-crimson-400 hover:text-crimson-100'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      {secret.method === 'password' ? (
        <input type="password" value={secret.password} onChange={(e) => secret.setPassword(e.target.value)}
          placeholder="Your password" autoComplete="current-password" aria-label="Password" className={SECRET_INPUT_CLASS} />
      ) : (
        <textarea value={secret.mnemonic} onChange={(e) => secret.setMnemonic(e.target.value)} placeholder="word1 word2 word3…"
          aria-label="Your 12 words" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          className={`${SECRET_INPUT_CLASS} h-24 resize-none`} />
      )}
    </div>
  );
}
