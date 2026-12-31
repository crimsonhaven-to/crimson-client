import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import { useTvEnabled } from '../tv';
import { useTitle } from '../useTitle';
import { useLumiStatus } from './hooks';
import LumiChat from './LumiChat';

export default function LumiChatPage() {
  useTitle('Lumi');
  const status = useLumiStatus();
  const tv = useTvEnabled();

  if (!status) {
    return (
      <div className="py-32 flex justify-center">
        <Loader2 className="w-8 h-8 text-crimson-500 animate-spin" />
      </div>
    );
  }

  if (!status.available) {
    return (
      <div className="max-w-md w-full mx-auto py-24 px-6 text-center space-y-4">
        <p className="text-base font-bold text-crimson-100">Lumi chat is not enabled for this account.</p>
        <Link
          to="/"
          data-tv-id="lumi-unavailable-home"
          data-tv-default=""
          className="inline-flex items-center justify-center px-5 py-2.5 bg-crimson-600 hover:bg-crimson-500 text-white rounded-2xl text-xs font-black uppercase tracking-widest transition-colors"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className={`max-w-4xl w-full mx-auto md:px-6 ${tv ? 'py-2' : 'py-3 lg:py-8'}`}>
      <div className={`${
        tv
          ? 'h-[calc(100dvh-6vw-6rem-var(--music-bar,0px))]'
          : 'h-[calc(100dvh-7rem-env(safe-area-inset-top)-var(--music-bar,0px)-var(--tab-bar,0px))]'
      } min-h-[16rem] bg-crimson-950/50 border border-crimson-900/60 rounded-3xl overflow-hidden flex flex-col`}>
        <LumiChat greeting={status.greetings?.[0] ?? null} />
      </div>
    </div>
  );
}
