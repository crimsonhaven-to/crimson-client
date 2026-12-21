import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, X } from 'lucide-react';
import { useNavLinks } from './navLinks';
import UnreadBadge from './UnreadBadge';

const TAB_PATHS = ['/', '/anime', '/shows', '/movies'];

// Players and the reader own the whole screen on a phone.
const FULL_SCREEN_ROUTES = ['/watch', '/read/', '/music/now', '/downloads/watch'];

function Tab({ to, onClick, label, icon: Icon, active, expanded, badge }) {
  const content = (
    <>
      <span className={`relative grid place-items-center w-12 h-7 transition-colors ${
        active ? 'text-crimson-500' : 'text-crimson-300'
      }`}>
        <Icon className="w-5 h-5" />
        {badge > 0 && <UnreadBadge count={badge} className="absolute -top-1 right-1" />}
      </span>
      <span className={`text-[10px] font-display uppercase tracking-wider ${active ? 'text-crimson-100' : 'text-[var(--muted)]'}`}>
        {label}
      </span>
    </>
  );
  const className = `nav-link ${active ? 'active' : ''} flex-1 flex flex-col items-center justify-center gap-1 h-full active:scale-95 transition-transform`;
  if (to) {
    return <Link to={to} onClick={onClick} className={className} aria-current={active ? 'page' : undefined}>{content}</Link>;
  }
  return <button type="button" onClick={onClick} className={className} aria-expanded={expanded}>{content}</button>;
}

// Below md the top bar keeps only the logo and the account menu; this carries the
// navigation. index.css sets --tab-bar from the .tab-bar element, so bars that sit
// above it (music, Lumi, toasts) stay correct without knowing about it.
export default function TabBar({ musicEnabled }) {
  const { browseLinks, personalLinks, unread, isCurrent } = useNavLinks(musicEnabled);
  const { pathname } = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (FULL_SCREEN_ROUTES.some((p) => pathname.startsWith(p))) return null;

  const tabs = browseLinks.filter((l) => TAB_PATHS.includes(l.to));
  const more = [...browseLinks.filter((l) => !TAB_PATHS.includes(l.to)), ...personalLinks];
  const moreActive = sheetOpen || more.some((l) => isCurrent(l.to));

  return (
    <div className="md:hidden">
      <div className="h-[var(--tab-bar)]" aria-hidden="true" />

      {sheetOpen && (
        <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm cp-fade" onClick={() => setSheetOpen(false)}>
          <div
            className="absolute inset-x-0 bottom-[var(--tab-bar)] mx-3 mb-3 p-4 max-h-[calc(100dvh-var(--tab-bar)-2rem-env(safe-area-inset-top))] overflow-y-auto bg-[var(--canvas)] border border-[var(--edge)] shadow-[0_-20px_60px_rgba(0,0,0,0.6)] cp-rise"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <p className="text-[11px] font-black uppercase tracking-[0.25em] text-crimson-400">Wander the haven</p>
              <button type="button" onClick={() => setSheetOpen(false)} className="p-1.5 rounded-lg text-crimson-400 hover:text-white" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {more.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setSheetOpen(false)}
                  className={`relative flex flex-col items-center gap-2 py-4 rounded-2xl border transition-all active:scale-95 ${
                    isCurrent(link.to)
                      ? 'bg-crimson-500/15 border-crimson-500/40 text-crimson-50'
                      : 'bg-crimson-900/20 border-crimson-900/60 text-crimson-200'
                  }`}
                >
                  <link.icon className="w-5 h-5 text-crimson-500" />
                  <span className="text-[10px] font-display uppercase tracking-wide">{link.label}</span>
                  {link.badge > 0 && <UnreadBadge count={link.badge} className="absolute top-2 right-2" />}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav
        className="tab-bar fixed inset-x-0 bottom-0 z-[80] flex items-stretch h-[var(--tab-bar)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] bg-[var(--canvas)] border-t border-[var(--edge)] shadow-[0_-10px_30px_rgba(0,0,0,0.4)]"
        aria-label="Main"
      >
        {tabs.map((link) => (
          <Tab key={link.to} to={link.to} onClick={() => setSheetOpen(false)} label={link.label} icon={link.icon} active={!sheetOpen && isCurrent(link.to)} />
        ))}
        <Tab onClick={() => setSheetOpen((o) => !o)} label="More" icon={LayoutGrid} active={moreActive} expanded={sheetOpen} badge={unread} />
      </nav>
    </div>
  );
}
