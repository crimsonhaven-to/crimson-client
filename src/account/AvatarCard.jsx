// Picking, changing and removing the profile picture other members see.
import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';

import Avatar from '../Avatar';
import { removeAvatar, uploadAvatar } from './avatar';

const BUTTON = 'flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-crimson-950/40 border border-crimson-900/60 text-crimson-300 hover:text-white hover:border-crimson-600 text-[11px] font-black uppercase tracking-widest transition-all disabled:opacity-50';

export default function AvatarCard({ profile }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const run = async (what, action) => {
    setBusy(what);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const picked = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) run('upload', () => uploadAvatar(file));
  };

  const name = profile?.username || profile?.handle || profile?.email;

  return (
    <div className="bg-crimson-950/30 backdrop-blur-xl border border-crimson-900/40 p-8 sm:p-10 rounded-3xl shadow-2xl">
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <Avatar url={profile?.avatar_url} name={name} className="w-24 h-24 text-3xl ring-2 ring-crimson-500/40" />
        <div className="flex-grow space-y-3 text-center sm:text-left">
          <div>
            <h3 className="display-heading text-lg text-crimson-50">Profile picture</h3>
            <p className="text-xs text-crimson-400">
              Shown to members next to your name. JPEG, PNG or WebP; cropped to a square.
            </p>
          </div>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            <button onClick={() => input.current.click()} disabled={busy !== null} className={BUTTON}>
              {busy === 'upload' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {profile?.avatar_url ? 'Change' : 'Upload'}
            </button>
            {profile?.avatar_url && (
              <button onClick={() => run('remove', removeAvatar)} disabled={busy !== null} className={BUTTON}>
                {busy === 'remove' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Remove
              </button>
            )}
          </div>
          {error && <p className="text-xs font-bold text-amber-400">{error}</p>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={picked} className="hidden" />
    </div>
  );
}
