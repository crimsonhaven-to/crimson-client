// The "prove it is you" input state: a password, or the 12 words, whichever
// the account has. `secrets()` turns what was typed into the shape
// e2ee/keyring takes. <SecretFields> draws it.
import { useState } from 'react';

import { useAuth } from './useAuth';

export const SECRET_INPUT_CLASS = 'w-full px-4 py-3 rounded-2xl bg-crimson-950/50 border border-crimson-900/60 text-crimson-50 placeholder-crimson-400 text-base sm:text-sm font-bold focus:outline-none focus:border-crimson-500/60';

export function useSecret(profile) {
  const { mnemonicSecret } = useAuth();
  const [method, setMethod] = useState(profile?.has_password ? 'password' : 'mnemonic');
  const [password, setPassword] = useState('');
  const [mnemonic, setMnemonic] = useState('');

  return {
    method, setMethod, password, setPassword, mnemonic, setMnemonic,
    filled: method === 'password' ? Boolean(password) : Boolean(mnemonic.trim()),
    secrets: async () => (method === 'password'
      ? { password }
      : { mnemonic: await mnemonicSecret(mnemonic.trim()) }),
    clear: () => { setPassword(''); setMnemonic(''); },
  };
}
