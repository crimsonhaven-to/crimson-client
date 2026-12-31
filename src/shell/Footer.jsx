import { Link } from 'react-router-dom';
import { CLIENT_VERSION, HOSTED_IN } from '../api/config';
import { SOCIAL_LINKS } from '../info/socialLinks';

export default function Footer() {
  return (
    <footer className="site-footer w-full border-t border-[var(--edge)] bg-[var(--canvas)] py-10 px-4 sm:px-6 z-10 relative">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
        <div className="col-span-2">
          <span className="text-xl sm:text-2xl font-black tracking-tighter text-crimson-500">
            crimson<span className="text-crimson-100 font-light">haven</span>
          </span>
          <p className="text-[var(--muted)] text-sm leading-relaxed max-w-sm mt-5 mb-6">
            Anime, shows, movies and manga, curated by Lumi.
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="px-3 py-1 bg-crimson-950/40 border border-crimson-900/60 rounded-lg text-[11px] font-black text-crimson-500 uppercase tracking-widest">v{CLIENT_VERSION}</div>
            <div className="px-3 py-1 bg-crimson-950/40 border border-crimson-900/60 rounded-lg text-[11px] font-black text-crimson-500 uppercase tracking-widest">Members Only</div>
            <div className="px-3 py-1 bg-crimson-950/40 border border-crimson-900/60 rounded-lg text-[11px] font-black text-crimson-500 uppercase tracking-widest">Hosted in {HOSTED_IN}</div>
          </div>
        </div>

        <div>
          <h4 className="slashes display-heading text-crimson-50 text-sm flex gap-3 items-center mb-4">Browse</h4>
          <div className="flex flex-col gap-3">
            <Link to="/anime" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Anime</Link>
            <Link to="/shows" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Shows</Link>
            <Link to="/movies" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Movies</Link>
            <Link to="/manga" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Manga</Link>
            <Link to="/favorites" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Favorites</Link>
          </div>
        </div>

        <div>
          <h4 className="slashes display-heading text-crimson-50 text-sm flex gap-3 items-center mb-4">Connect</h4>
          <div className="flex flex-col gap-3">
            <Link to="/about" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">About Us</Link>
            <Link to="/extension" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Companion</Link>
            <Link to="/disclaimer" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Disclaimer</Link>
            <Link to="/changelog" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">Chronicle</Link>
            {SOCIAL_LINKS.slice(0, 3).map(({ label, href }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="text-[var(--muted)] hover:text-crimson-400 transition-colors text-sm">{label}</a>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-[var(--edge)] flex flex-col gap-4">
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          Disclaimer: <span className="text-crimson-400">crimsonhaven does not host, store, or upload any file assets locally. Any legal issues should be taken up with the providers directly :3</span>{' '}
          <Link to="/disclaimer" className="text-crimson-500 hover:text-crimson-400 underline underline-offset-2 transition-colors font-black">
            Read More
          </Link>
        </p>
        <p className="font-mono text-[11px] text-[var(--muted)] uppercase tracking-wider">&copy; {new Date().getFullYear()} Crimsonhaven. All rites reserved.</p>
      </div>
    </footer>
  );
}
