import { useLocation } from 'react-router-dom';
import { Sparkles, Flame, Tv, Clapperboard, BookOpen, Radio, HardDrive, Music, MessageCircle, Heart, History, CalendarDays, ArrowDownToLine } from 'lucide-react';
import { usePublicConfig } from '../api/client';
import { hasDownloads } from '../music/downloads';
import { useUnreadCount } from '../messages/unread';

// Shared by the top bar on wide screens and the tab bar on phones.
export function useNavLinks(musicEnabled, { lumiEnabled = false } = {}) {
  // The local library only exists on operator builds that configured a source.
  const { local_library_enabled: localEnabled, live_tv_enabled: liveTvEnabled } = usePublicConfig();
  // Offline the profile never loads, so downloads on this device keep Music reachable.
  const showMusic = musicEnabled || hasDownloads();
  const unread = useUnreadCount();
  const { pathname } = useLocation();

  const browseLinks = [
    { to: "/", label: "Home", icon: Sparkles },
    { to: "/anime", label: "Anime", icon: Flame },
    { to: "/shows", label: "Shows", icon: Tv },
    { to: "/movies", label: "Movies", icon: Clapperboard },
    { to: "/manga", label: "Manga", icon: BookOpen },
    { to: "/live", label: "Live TV", icon: Radio, live: true },
    { to: "/local", label: "Local", icon: HardDrive, local: true },
    { to: "/music", label: "Music", icon: Music, music: true },
  ].filter(l => (!l.local || localEnabled) && (!l.live || liveTvEnabled) && (!l.music || showMusic));
  const personalLinks = [
    ...(lumiEnabled ? [{ to: "/chat", label: "Lumi", icon: Sparkles }] : []),
    { to: "/messages", label: "Messages", icon: MessageCircle, badge: unread },
    { to: "/favorites", label: "Favorites", icon: Heart },
    { to: "/recently-watched", label: "History", icon: History },
    { to: "/calendar", label: "Calendar", icon: CalendarDays },
    { to: "/downloads", label: "Downloads", icon: ArrowDownToLine },
  ];
  const isCurrent = (to) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

  return { browseLinks, personalLinks, unread, isCurrent };
}
