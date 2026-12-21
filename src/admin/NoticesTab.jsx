// Notices on every member's home page: posting one for a set time, and taking
// one down early.
import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, RefreshCw, Trash2 } from 'lucide-react';

import { adminApi } from './api';
import { fmtDate } from './format';
import { LEVEL_STYLES } from '../home/noticeLevels';

const DURATIONS = [
  ['30 minutes', 30],
  ['2 hours', 120],
  ['1 day', 24 * 60],
  ['3 days', 3 * 24 * 60],
  ['1 week', 7 * 24 * 60],
  ['30 days', 30 * 24 * 60],
];
const UNITS = { minutes: 1, hours: 60, days: 24 * 60 };
const FIELD = 'w-full px-4 py-3 bg-crimson-950/60 border border-crimson-900/60 rounded-2xl text-crimson-50 text-sm font-bold focus:outline-none focus:border-crimson-500';
const LABEL = 'text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 ml-1';

function PostForm({ notify, onPosted }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [level, setLevel] = useState('info');
  const [preset, setPreset] = useState(24 * 60);
  const [custom, setCustom] = useState({ amount: 12, unit: 'hours' });
  const [posting, setPosting] = useState(false);

  const minutes = preset === 'custom' ? Math.round(Number(custom.amount) * UNITS[custom.unit]) : preset;

  const post = async (e) => {
    e.preventDefault();
    setPosting(true);
    try {
      const res = await adminApi.postNotice({ title: title.trim() || null, body, level, duration_minutes: minutes });
      if (res.success) {
        notify('Notice posted', true);
        setTitle('');
        setBody('');
        onPosted();
      } else {
        notify(typeof res.detail === 'string' ? res.detail : 'Check the duration: 5 minutes to 1 year', false);
      }
    } catch { notify('Failed to post the notice', false); }
    finally { setPosting(false); }
  };

  return (
    <form onSubmit={post} className="bg-crimson-950/40 border border-crimson-900/50 rounded-3xl p-6 space-y-5">
      <h3 className="text-sm font-black text-crimson-50 uppercase tracking-tighter flex items-center gap-2">
        <Megaphone className="w-5 h-5 text-crimson-500" /> Post a notice
      </h3>
      <div className="space-y-2">
        <label className={LABEL} htmlFor="notice-title">Title (optional)</label>
        <input id="notice-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className={FIELD} />
      </div>
      <div className="space-y-2">
        <label className={LABEL} htmlFor="notice-body">Message</label>
        <textarea id="notice-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} required
          className={`${FIELD} h-28 resize-y font-medium`} />
      </div>
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="space-y-2 flex-1">
          <label className={LABEL} htmlFor="notice-level">Level</label>
          <select id="notice-level" value={level} onChange={(e) => setLevel(e.target.value)} className={FIELD}>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="space-y-2 flex-1">
          <label className={LABEL} htmlFor="notice-duration">Show for</label>
          <select id="notice-duration" value={preset}
            onChange={(e) => setPreset(e.target.value === 'custom' ? 'custom' : Number(e.target.value))} className={FIELD}>
            {DURATIONS.map(([label, value]) => <option key={value} value={value}>{label}</option>)}
            <option value="custom">Custom…</option>
          </select>
        </div>
      </div>
      {preset === 'custom' && (
        <div className="flex gap-3">
          <input type="number" min="1" value={custom.amount} aria-label="Amount"
            onChange={(e) => setCustom({ ...custom, amount: e.target.value })} className={FIELD} />
          <select value={custom.unit} aria-label="Unit" onChange={(e) => setCustom({ ...custom, unit: e.target.value })} className={FIELD}>
            {Object.keys(UNITS).map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
      )}
      <button type="submit" disabled={posting || !body.trim() || !(minutes >= 5)}
        className="flex items-center gap-2 px-6 py-3 bg-crimson-600 hover:bg-crimson-500 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all disabled:opacity-50">
        <Plus className="w-4 h-4" /> {posting ? 'Posting…' : 'Post notice'}
      </button>
    </form>
  );
}

export default function NoticesTab({ notify }) {
  const [notices, setNotices] = useState([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await adminApi.listNotices();
      if (res.success) { setNotices(res.notices); setLoadedAt(Date.now()); }
    } catch { notify('Failed to load notices', false); }
    finally { setLoading(false); }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  const remove = async (id) => {
    try {
      const res = await adminApi.deleteNotice(id);
      if (res.success) { notify('Notice deleted', true); await load(); }
      else notify(res.detail || 'Could not delete', false);
    } catch { notify('Could not delete', false); }
  };

  return (
    <div className="space-y-8">
      <PostForm notify={notify} onPosted={load} />
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-crimson-50 uppercase tracking-tighter">All notices</h3>
          <button onClick={() => { setLoading(true); load(); }} aria-label="Refresh" className="p-2 text-crimson-400 hover:text-crimson-100">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        {notices.length === 0 && !loading && <p className="text-sm text-crimson-400 italic">No notices yet.</p>}
        {notices.map((n) => {
          const live = new Date(n.expires_at).getTime() > loadedAt;
          return (
            <div key={n.id} className={`flex items-start gap-4 p-5 rounded-2xl border ${LEVEL_STYLES[n.level].box} ${live ? '' : 'opacity-50'}`}>
              <div className="min-w-0 flex-grow space-y-1">
                {n.title && <p className="font-black text-crimson-50">{n.title}</p>}
                <p className="text-sm text-crimson-200 whitespace-pre-wrap wrap-anywhere">{n.body}</p>
                <p className="text-[11px] text-crimson-400">
                  {live ? 'Live' : 'Expired'} · {n.level} · posted {fmtDate(n.created_at)}{n.author && ` by ${n.author}`} · until {fmtDate(n.expires_at)}
                </p>
              </div>
              <button onClick={() => remove(n.id)} aria-label="Delete notice"
                className="p-2 rounded-xl text-crimson-400 hover:text-red-400 hover:bg-red-950/30">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
