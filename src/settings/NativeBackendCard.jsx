import { Server, ArrowLeftRight } from 'lucide-react';
import { API_BASE_URL } from '../api/config';

export default function NativeBackendCard() {
  if (!window.CrimsonNative) return null;
  const canManage = typeof window.CrimsonNative.backends?.manage === 'function';
  return (
    <div className="preference-panel space-y-6 relative overflow-hidden">
      <div className="space-y-3 relative z-10">
        <div className="flex items-center gap-3 text-crimson-500">
          <Server className="w-6 h-6" />
          <h3 className="display-heading text-lg text-crimson-50">Your Haven</h3>
        </div>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed max-w-md">
          This app is bound to <span className="text-crimson-300 font-bold break-all">{API_BASE_URL}</span>.
          Each haven keeps its own login, settings and downloads, so wandering to another
          one and back loses nothing.
        </p>
      </div>
      {canManage && (
        <div className="relative z-10 flex flex-wrap gap-3" data-tv-row="native-backend-actions">
          <button
            type="button"
            data-tv-id="native-backend-switch"
            onClick={() => window.CrimsonNative.backends?.manage?.()}
            className="px-7 py-4 rounded-2xl bg-crimson-600 hover:bg-crimson-500 text-white font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg"
          >
            <ArrowLeftRight className="w-4 h-4" /> Switch Haven
          </button>
        </div>
      )}
    </div>
  );
}
