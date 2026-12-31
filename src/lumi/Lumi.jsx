// Mounted once at the app root. Renders nothing unless the backend grants this
// viewer chat (deny-by-default), so for most accounts it costs one small request.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronLeft, Sparkles } from 'lucide-react';

import { useTvEnabled } from '../tv';
import { useLumiStatus } from './hooks';
import LumiChat from './LumiChat';

// The watch pages own the whole viewport and their controls sit exactly where
// the summon button would. Hiding it there beats floating a button over the
// player's seek bar.
const HIDDEN_ON = [/^\/watch/, /^\/watch-show/, /^\/watch-movie/, /^\/watch-local/, /^\/watch-live/, /^\/downloads\/watch/, /^\/messages/, /^\/chat/];

// The manga reader keeps its own controls near the bottom edge, and on a phone
// the summon button lands on top of them. Rather than hide her there too, the
// button tucks itself off the right edge once it has been ignored this long,
// leaving a sliver to tap when she is actually wanted.
const TUCK_AFTER_MS = 4000;

export default function Lumi() {
  const tv = useTvEnabled();
  const status = useLumiStatus(!tv);
  const [open, setOpen] = useState(false);
  const [tucked, setTucked] = useState(false);
  const [greeting, setGreeting] = useState(null);
  const { pathname } = useLocation();

  // Picked on summon, not during render: Math.random() is impure, and calling it in
  // a render path is a lint error and a trap under concurrent rendering.
  const summon = () => {
    const pool = status?.greetings || [];
    if (pool.length) setGreeting(pool[Math.floor(Math.random() * pool.length)]);
    setTucked(false);
    setOpen(true);
  };

  useEffect(() => {
    if (open || tucked) return undefined;
    const timer = setTimeout(() => setTucked(true), TUCK_AFTER_MS);
    return () => clearTimeout(timer);
  }, [open, tucked]);

  // Escape closes, matching every other overlay in the app.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (tv) return null;
  if (!status?.available) return null;
  if (HIDDEN_ON.some((re) => re.test(pathname))) return null;

  return (
    <>
      {!open && (
        <button
          onClick={tucked ? () => setTucked(false) : summon}
          title={tucked ? 'Bring Lumi back' : 'Summon Lumi'}
          // --music-bar and --tab-bar are the heights of the bars pinned below, so this sits above them.
          className={`lumi-summon fixed bottom-[calc(1.5rem+var(--music-bar,0px)+var(--tab-bar,0px))] right-6 z-[80] w-14 h-14 rounded-full bg-crimson-600 hover:bg-crimson-500 text-white shadow-[0_10px_30px_rgba(255,0,60,0.35)] flex items-center transition-all duration-500 ${
            tucked ? 'translate-x-14 opacity-70 justify-start pl-1.5' : 'justify-center hover:scale-105'
          }`}
        >
          {tucked ? <ChevronLeft className="w-4 h-4" /> : <Sparkles className="w-6 h-6" />}
        </button>
      )}

      {open && (
        <div className="fixed inset-y-0 right-0 z-[90] w-full sm:w-[26rem] bg-crimson-950/95 backdrop-blur-xl border-l border-crimson-900/60 shadow-2xl flex flex-col">
          <LumiChat greeting={greeting} onClose={() => setOpen(false)} autoFocusInput />
        </div>
      )}
    </>
  );
}
