import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle, User, Sparkles, LogOut, Shield, SlidersHorizontal, Wallet } from 'lucide-react';
import { useHealthStatus } from '../api/useHealthStatus';
import { useAuth } from '../account/useAuth';
import { useProfile } from '../account/profile';
import Avatar from '../Avatar';
import { forgetDownloads } from '../music/downloads';
import { forgetListens } from '../music/listens';
import { forgetVideoDownloads } from '../offline/queue';
import { close as closeMusic } from '../music/player';
import { backgroundChecks } from '../messages/systemNotifications';
import { useLumiStatus } from '../lumi/hooks';
import { useNavLinks } from './navLinks';
import UnreadBadge from './UnreadBadge';
import { useTvEnabled, useTvLayer } from '../tv';

export default function Navbar({ musicEnabled }) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menu = useRef(null);
  const menuPanel = useRef(null);
  const tv = useTvEnabled();
  const lumiStatus = useLumiStatus(tv);
  const { logout } = useAuth();
  const { health } = useHealthStatus();
  const profile = useProfile();
  const isAdmin = !!profile?.is_admin;
  const { browseLinks, personalLinks, isCurrent } = useNavLinks(musicEnabled, { lumiEnabled: tv && !!lumiStatus?.available });
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useTvLayer(menuPanel, { onClose: () => setUserMenuOpen(false), active: userMenuOpen });

  useEffect(() => {
    if (!userMenuOpen) return;
    const outside = event => {
      if (!menu.current?.contains(event.target)) setUserMenuOpen(false);
    };
    const escape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setUserMenuOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [userMenuOpen]);

  const handleLogout = () => {
    setUserMenuOpen(false);
    // Nothing of this account's music or videos stays on a device someone else may use next.
    closeMusic();
    forgetDownloads();
    forgetVideoDownloads();
    forgetListens();
    backgroundChecks.stop().catch(() => {});
    logout();
    navigate('/');
  };

  // Informational pages and Admin live in the account dropdown because a label for
  // everything no longer fits one bar.
  const navLinkClass = 'nav-link flex items-center gap-1.5 px-2 xl:px-2.5 h-full';

  return (
    <nav data-tv-row="nav" className={`${pathname.startsWith('/read/') ? 'relative' : 'sticky top-0'} z-50 pt-[env(safe-area-inset-top)] px-4 sm:px-6 border-b border-[var(--edge)] bg-[var(--canvas)]`}>
      <span key={pathname} className="nav-sweep" aria-hidden="true" />
      <div className="max-w-7xl mx-auto flex items-center justify-between h-14 md:h-17">
        <Link to="/" className="flex items-center space-x-2 cursor-pointer group" onClick={() => setUserMenuOpen(false)}>
          <span className="text-xl sm:text-2xl font-black tracking-tighter text-crimson-500 group-hover:text-crimson-400 transition-colors">
            crimson<span className="text-crimson-100 font-light">haven</span>
          </span>
        </Link>

        <div className="hidden md:flex h-full font-display text-xs uppercase tracking-wider items-center">
          {browseLinks.map(link => (
            <Link key={link.to} to={link.to} title={link.label} aria-label={link.label} aria-current={isCurrent(link.to) ? "page" : undefined} className={navLinkClass}>
              <link.icon className="w-4 h-4" /> <span className={tv ? 'inline' : 'hidden xl:inline'}>{link.label}</span>
            </Link>
          ))}
          <span className="w-px h-5 mx-1 lg:mx-3 bg-[var(--edge)]" />
          {personalLinks.map(link => (
            <Link key={link.to} to={link.to} title={link.label} aria-label={link.badge ? `${link.label} (${link.badge} unread)` : link.label}
              aria-current={isCurrent(link.to) ? "page" : undefined} className={navLinkClass}>
              <link.icon className="w-4 h-4" />
              {tv && <span>{link.label}</span>}
              {link.badge > 0 && <UnreadBadge count={link.badge} className="absolute top-2 -right-0.5" />}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {health && !tv && (
            <div className="hidden 2xl:flex items-center gap-2 px-3 py-1.5 bg-crimson-950/40 border border-crimson-900/60 rounded-xl">
              <div className={`w-2 h-2 rounded-full ${['healthy', 'ok'].includes(health.status) ? 'bg-green-500' : 'bg-crimson-600'} animate-pulse`}></div>
              <span className="text-[11px] font-black text-crimson-400 uppercase tracking-widest">{health?.mode || 'ONLINE'}</span>
            </div>
          )}

          <div ref={menu} className="relative">
            <button
              onClick={() => setUserMenuOpen(o => !o)}
              className="w-11 h-11 bg-crimson-500/10 border border-[var(--edge)] flex items-center justify-center hover:bg-crimson-900/20 hover:border-crimson-600 transition-all group"
              aria-label="Account menu" aria-expanded={userMenuOpen}
            >
              {profile?.avatar_url
                ? <Avatar url={profile.avatar_url} name={profile.username || profile.handle} className="w-9 h-9" />
                : <User className="w-5 h-5 text-crimson-400 group-hover:text-crimson-500" />}
            </button>

            {userMenuOpen && (
              <div ref={menuPanel} className="cp-rise absolute top-full right-0 mt-2 w-64 max-h-[calc(100dvh-5rem-var(--tab-bar)-env(safe-area-inset-top))] overflow-y-auto bg-[var(--canvas)] border border-[var(--edge)] shadow-2xl z-50">
                <div className="p-4 border-b border-crimson-900/20 bg-crimson-600/5">
                  <p className="text-xs font-black text-crimson-400 uppercase tracking-widest mb-1">Session</p>
                  <p className="text-crimson-50 font-bold truncate">{profile?.username || 'Sanctuary Dweller'}</p>
                </div>
                <div className="p-2">
                  <Link
                    to="/account"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all"
                  >
                    <User className="w-4 h-4" /> Profile
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all"
                  >
                    <SlidersHorizontal className="w-4 h-4" /> Preferences
                  </Link>
                  <Link
                    to="/wrapped"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all"
                  >
                    <Sparkles className="w-4 h-4" /> Crimson Wrapped
                  </Link>
                  <div className="my-2 border-t border-crimson-900/20" />
                  <Link to="/support" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all">
                    <Wallet className="w-4 h-4" /> Support Us
                  </Link>
                  <Link to="/supporters" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all">
                    <Sparkles className="w-4 h-4" /> Mortals
                  </Link>
                  <Link to="/about" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all">
                    <HelpCircle className="w-4 h-4" /> About Us
                  </Link>
                  <div className="my-2 border-t border-crimson-900/20" />
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-300 hover:text-crimson-50 hover:bg-crimson-900/20 rounded-xl transition-all"
                    >
                      <Shield className="w-4 h-4" /> Admin Dashboard
                    </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-crimson-500 hover:bg-crimson-600/10 rounded-xl transition-all"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
