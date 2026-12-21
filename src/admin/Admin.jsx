import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity, Bot, Download, DownloadCloud, HardDrive, HeartPulse, KeyRound, LineChart, Megaphone, MessageCircle, Music,
  RefreshCw, Server, Shield, ShieldAlert, ShieldOff, Ticket, Users,
} from 'lucide-react';

import { useTitle } from '../useTitle';
import { useProfile } from '../account/profile';
import { adminApi } from './api';
import { TabButton, Toast } from './ui';
import OverviewTab from './OverviewTab';
import HealthTab from './HealthTab';
import UsersTab from './UsersTab';
import InvitesTab from './InvitesTab';
import SourcesTab from './SourcesTab';
import CacheTab from './CacheTab';
import DownloadsTab from './DownloadsTab';
import ApiKeysTab from './ApiKeysTab';
import SecurityTab from './SecurityTab';
import SystemTab from './SystemTab';
import MetricsTab from './MetricsTab';
import LumiTab from './LumiTab';
import MusicTab from './MusicTab';
import MessagesTab from './MessagesTab';
import NoticesTab from './NoticesTab';
import PageHeading from '../shell/PageHeading';

const AdminPage = () => {
  useTitle('Admin Sanctum');
  const profile = useProfile();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [system, setSystem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const notify = useCallback((msg, ok = true) => {
    setToast({ msg, type: ok ? 'ok' : 'err' });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const loadStats = useCallback(async () => {
    try {
      // Source health probes 11 upstreams, so it loads lazily in its own tab instead.
      const [s, h, sys] = await Promise.all([adminApi.stats(), adminApi.health(), adminApi.system()]);
      if (s.success) setStats(s);
      setHealth(h);
      if (sys.success) setSystem(sys.system);
    } catch { /* surfaced as empty dashboard */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  // The API would 403 anyway; this is just nicer.
  if (profile && !profile.is_admin) {
    return (
      <div className="max-w-md w-full mx-auto px-6 py-32 text-center space-y-6">
        <ShieldOff className="w-14 h-14 text-crimson-400 mx-auto" />
        <h2 className="text-3xl font-black text-crimson-50 uppercase tracking-tighter">Access <span className="text-crimson-500">Denied</span></h2>
        <p className="text-xs text-crimson-400 font-medium leading-relaxed">This sanctum is reserved for the haven's keepers. Your vessel lacks the crimson seal.</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
      <div className="border-b border-crimson-900/30 pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <PageHeading icon={Shield} title="Admin" accent="Sanctum" subtitle="Keeper controls for the dark network" />
        <button onClick={() => { setLoading(true); loadStats(); }} className="group flex items-center gap-2.5 px-5 py-3 bg-crimson-950/40 border border-crimson-900/60 rounded-2xl text-crimson-400 hover:text-white hover:border-crimson-500 transition-all text-[11px] font-black uppercase tracking-widest self-start sm:self-auto">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : 'group-hover:rotate-90 transition-transform'}`} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <TabButton active={tab === 'overview'} onClick={() => setTab('overview')} icon={Activity} label="Overview" />
        <TabButton active={tab === 'health'} onClick={() => setTab('health')} icon={HeartPulse} label="Health" />
        <TabButton active={tab === 'metrics'} onClick={() => setTab('metrics')} icon={LineChart} label="Metrics" />
        <TabButton active={tab === 'security'} onClick={() => setTab('security')} icon={ShieldAlert} label="Security" />
        <TabButton active={tab === 'users'} onClick={() => setTab('users')} icon={Users} label="Users" />
        <TabButton active={tab === 'lumi'} onClick={() => setTab('lumi')} icon={Bot} label="Lumi" />
        <TabButton active={tab === 'music'} onClick={() => setTab('music')} icon={Music} label="Music" />
        <TabButton active={tab === 'messages'} onClick={() => setTab('messages')} icon={MessageCircle} label="Messages" />
        <TabButton active={tab === 'notices'} onClick={() => setTab('notices')} icon={Megaphone} label="Notices" />
        <TabButton active={tab === 'invites'} onClick={() => setTab('invites')} icon={Ticket} label="Invites" />
        <TabButton active={tab === 'sources'} onClick={() => setTab('sources')} icon={HardDrive} label="Sources" />
        <TabButton active={tab === 'cache'} onClick={() => setTab('cache')} icon={DownloadCloud} label="Cache" />
        <TabButton active={tab === 'downloads'} onClick={() => setTab('downloads')} icon={Download} label="Downloads" />
        <TabButton active={tab === 'keys'} onClick={() => setTab('keys')} icon={KeyRound} label="Bridge Keys" />
        <TabButton active={tab === 'system'} onClick={() => setTab('system')} icon={Server} label="System" />
      </div>

      <div>
        {tab === 'overview' && (loading && !stats
          ? <div className="py-24 text-center text-crimson-400 animate-pulse text-[11px] font-black uppercase tracking-[0.2em]">Gathering diagnostics…</div>
          : <OverviewTab stats={stats} health={health} system={system} />)}
        {tab === 'health' && <HealthTab notify={notify} />}
        {tab === 'metrics' && <MetricsTab notify={notify} />}
        {tab === 'security' && <SecurityTab notify={notify} />}
        {tab === 'users' && <UsersTab notify={notify} />}
        {tab === 'lumi' && <LumiTab notify={notify} />}
        {tab === 'music' && <MusicTab notify={notify} />}
        {tab === 'messages' && <MessagesTab notify={notify} />}
        {tab === 'notices' && <NoticesTab notify={notify} />}
        {tab === 'invites' && <InvitesTab notify={notify} />}
        {tab === 'sources' && <SourcesTab notify={notify} />}
        {tab === 'cache' && <CacheTab notify={notify} />}
        {tab === 'downloads' && <DownloadsTab notify={notify} />}
        {tab === 'keys' && <ApiKeysTab notify={notify} />}
        {tab === 'system' && <SystemTab stats={stats} system={system} notify={notify} refreshStats={loadStats} />}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};

export default AdminPage;
