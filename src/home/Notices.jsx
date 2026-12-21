// Notices an admin posted, at the top of the home page until they expire or
// the member dismisses them.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

import { apiJson } from '../api/client';
import { LEVEL_STYLES } from './noticeLevels';

const DISMISSED = 'crimson:notices:dismissed';

const dismissedIds = () => {
  try { return new Set(JSON.parse(localStorage.getItem(DISMISSED)) || []); } catch { return new Set(); }
};

export default function Notices() {
  const [notices, setNotices] = useState([]);
  const [dismissed, setDismissed] = useState(dismissedIds);

  useEffect(() => {
    let live = true;
    apiJson('/notices').then((d) => { if (live) setNotices(d.notices); }, () => {});
    return () => { live = false; };
  }, []);

  const dismiss = (id) => {
    // Only ids still live are kept, so the list never grows past a few entries.
    const next = new Set([...dismissed].filter((d) => notices.some((n) => n.id === d)));
    next.add(id);
    localStorage.setItem(DISMISSED, JSON.stringify([...next]));
    setDismissed(next);
  };

  const shown = notices.filter((n) => !dismissed.has(n.id));
  if (!shown.length) return null;

  return (
    <section aria-label="Notices" className="space-y-3">
      {shown.map((n) => {
        const { icon: Icon, box, accent } = LEVEL_STYLES[n.level] || LEVEL_STYLES.info;
        return (
          <div key={n.id} role={n.level === 'info' ? 'status' : 'alert'}
            className={`flex items-start gap-4 p-5 rounded-2xl border ${box}`}>
            <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${accent}`} />
            <div className="min-w-0 flex-grow space-y-1">
              {n.title && <p className="font-black text-crimson-50">{n.title}</p>}
              <p className="text-sm text-crimson-200 whitespace-pre-wrap wrap-anywhere">{n.body}</p>
            </div>
            <button onClick={() => dismiss(n.id)} aria-label="Dismiss notice"
              className="p-1.5 rounded-lg text-crimson-400 hover:text-crimson-100 hover:bg-crimson-900/40">
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </section>
  );
}
