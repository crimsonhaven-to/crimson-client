import { useId, useRef } from 'react';
import { useTvLayer } from '../tv';

export default function Dialog({ icon: Icon, title, subtitle, onClose, children }) {
  const titleId = useId();
  const panelRef = useRef(null);
  useTvLayer(panelRef, { onClose });
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-full overflow-y-auto bg-crimson-950 border border-crimson-900/70 rounded-3xl shadow-[0_30px_80px_rgba(0,0,0,0.7)] p-5 sm:p-7 space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-crimson-500/10 border border-crimson-500/30">
            <Icon className="w-6 h-6 text-crimson-400" />
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className="text-xl font-black text-crimson-50 uppercase tracking-tight leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-crimson-500 font-bold truncate">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
