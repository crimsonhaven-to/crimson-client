// How much members message each other. Counts only: the dashboard never reads a
// chat. Each member's handle and message count are on the Users tab.
import { useEffect, useState } from 'react';
import { AtSign, Lock, MessageCircle, MessagesSquare, Send, UserX, Users } from 'lucide-react';

import { adminApi } from './api';
import { StatCard } from './ui';

export default function MessagesTab({ notify }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    adminApi.messagingStats().then(
      (res) => (res.success ? setStats(res) : notify('Failed to load messaging stats', false)),
      () => notify('Failed to load messaging stats', false),
    );
  }, [notify]);

  if (!stats) {
    return <div className="py-24 text-center text-crimson-400 animate-pulse text-[11px] font-black uppercase tracking-[0.2em]">Counting whispers…</div>;
  }

  return (
    <section className="space-y-4">
      <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-500 flex items-center gap-3">
        <MessageCircle className="w-4 h-4" /> Messaging <div className="h-px bg-crimson-900/30 flex-grow" />
      </h3>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="With Handle" value={stats.members_with_handle} sub={`of ${stats.members_total} members`} icon={AtSign} accent="text-crimson-500" />
        <StatCard label="Private Chats" value={stats.rooms_direct} icon={MessageCircle} />
        <StatCard label="Groups" value={stats.rooms_group} icon={MessagesSquare} />
        <StatCard label="Messages" value={stats.messages_total} icon={Send} accent="text-green-400" />
        <StatCard label="End-to-end encrypted" value={stats.messages_encrypted} sub={`of ${stats.messages_total} messages`} icon={Lock} accent="text-green-400" />
        <StatCard label="Sent (24h)" value={stats.messages_24h} icon={Send} />
        <StatCard label="Sent (7d)" value={stats.messages_7d} icon={Send} />
        <StatCard label="Senders (7d)" value={stats.senders_7d} icon={Users} accent="text-green-400" />
        <StatCard label="Blocks" value={stats.blocks_total} icon={UserX} accent="text-amber-400" />
      </div>
    </section>
  );
}
