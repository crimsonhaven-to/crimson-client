import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Film, AlertTriangle, ChevronRight, X, Sparkles, Flame, Tv, Puzzle, BookOpen, Play } from 'lucide-react';
import { useTheme, themedAsset } from '../account/theme';
import Halo from '../shell/Halo';
import TitleSearch from './TitleSearch';
import './home.css';
import { SeeAll } from '../browse/hubKit';
import { useTrendingAnime } from '../anime/hooks';
import { useTrendingShows } from '../shows/hooks';
import { useTrendingMovies } from '../movies/hooks';
import { useTrendingManga } from '../manga/hooks';
import { useContinueWatching, useRecommendations } from './hooks';
import { continueWatchingHref, toTvContinueCards } from './continueWatching';
import { useProfile } from '../account/profile';
import { useTitle } from '../useTitle';
import { useTvEnabled } from '../tv';
import { useLumiStatus } from '../lumi/hooks';
import ContentRow from './ContentRow';
import Notices from './Notices';
import { useCompanionNudge } from '../sources/companion';

function PlaybackNotice() {
  const { show, dismiss } = useCompanionNudge();
  return (
    <div className="playback-notice">
      <p role="alert" className="flex items-center gap-3">
        <AlertTriangle size={17} className="shrink-0 text-crimson-400" />
        Allow this site in your ad blocker so your browser can load streams.
      </p>
      {show && (
        <div className="flex items-center justify-between gap-3">
          <Link to="/extension" className="flex items-center gap-3 text-crimson-300 hover:text-crimson-50">
            <Puzzle size={17} /> Get Crimson Companion <ChevronRight size={15} />
          </Link>
          <button type="button" onClick={dismiss} aria-label="Dismiss Companion" className="p-3 hover:text-crimson-400"><X size={16} /></button>
        </div>
      )}
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  useTitle('Search Home');
  const theme = useTheme();
  const portrait = themedAsset(theme === 'catgirl' ? 'lumi_nobackground' : 'secret_sideways', theme);
  const [apiError, setApiError] = useState(null);

  const tv = useTvEnabled();
  const lumiStatus = useLumiStatus(tv);
  const { items: rawContinueWatching } = useContinueWatching(tv);
  const continueItems = useMemo(() => toTvContinueCards(rawContinueWatching), [rawContinueWatching]);
  const { trendingAnimes, trendLoading } = useTrendingAnime();
  const { trendingShows, trendLoading: showsLoading } = useTrendingShows();
  const { trendingMovies, trendLoading: moviesLoading } = useTrendingMovies();
  const { trendingManga, trendLoading: mangaLoading } = useTrendingManga();
  const { recommendations, basedOn, loading: recsLoading } = useRecommendations(18);
  const profile = useProfile();
  const displayName = profile?.username;

  const openOverview = (item) => {
    if (item.kind === 'local' && item.id) {
      navigate(`/local/${item.id}`);
    } else if (item.kind === 'movie') {
      navigate(`/movie/${item.tmdb_id}`);
    } else if (item.kind === 'manga' && item.anilist_id) {
      navigate(`/manga/${item.anilist_id}`);
    } else if (item.kind === 'show' || (!item.anilist_id && item.tmdb_id)) {
      navigate(`/show/${item.tmdb_id}`);
    } else if (item.anilist_id) {
      navigate(`/anime/${item.anilist_id}`);
    } else {
      setApiError('Selection failed: missing identifier.');
    }
  };

  const openContinue = (item) => {
    const href = continueWatchingHref(item);
    if (href) navigate(href);
    else openOverview(item);
  };

  const recsTitle = displayName ? 'Recommended for You,' : 'Recommended for';
  const recsAccent = displayName || 'You';
  const recsSubtitle = basedOn?.top_genres?.length
    ? `Woven from your love of ${basedOn.top_genres.slice(0, 3).map(g => g.genre).join(' · ')}`
    : 'Curated by Luminas from what you adore';

  return (
    <div className="home mx-auto w-full max-w-7xl md:px-6 pb-16">
      <div className="home-hero">
        <div className="home-art" aria-hidden="true">
          <Halo />
          <img src={portrait} alt="" fetchPriority="high" />
        </div>
        <div className="home-copy" data-tv-row="search">
          <p className="slashes flex items-center gap-3 text-crimson-300 font-display uppercase">
            Seamlessly streaming the dark network
          </p>
          <h1 className="font-black tracking-tighter text-crimson-50 uppercase">
            crimson<span className="text-crimson-500 font-light">haven</span>
          </h1>
          <TitleSearch onSelect={openOverview} />
          {tv && lumiStatus?.available && (
            <div className="mt-4">
              <Link
                to="/chat"
                data-tv-id="home-lumi"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-crimson-950/70 border border-crimson-700/60 hover:bg-crimson-900/50 text-crimson-100 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors"
              >
                <Sparkles className="w-4 h-4 text-crimson-500" />
                Ask Lumi
              </Link>
            </div>
          )}
        </div>
      </div>
      <div className="px-4 md:px-0 pt-4"><Notices /></div>
      <PlaybackNotice />
      {apiError && <p role="alert" className="py-4 text-crimson-400">{apiError}</p>}

      {tv && continueItems.length > 0 && (
        <ContentRow
          icon={<Play className="w-6 h-6" />}
          title="Continue"
          accent="Watching"
          items={continueItems}
          loading={false}
          onSelect={openContinue}
        />
      )}

      {(recsLoading || recommendations.length > 0) && (
        <ContentRow
          icon={<Sparkles className="w-6 h-6" />}
          title={recsTitle}
          accent={recsAccent}
          subtitle={recsSubtitle}
          items={recommendations}
          loading={recsLoading}
          onSelect={openOverview}
        />
      )}

      <ContentRow
        icon={<Flame className="w-6 h-6" />}
        title="Trending"
        accent="Anime"
        items={trendingAnimes}
        loading={trendLoading}
        onSelect={openOverview}
        cta={<Link to="/anime"><SeeAll>See all</SeeAll></Link>}
      />

      <ContentRow
        icon={<Tv className="w-6 h-6" />}
        title="Trending"
        accent="Shows"
        items={trendingShows}
        loading={showsLoading}
        onSelect={openOverview}
        cta={<Link to="/shows"><SeeAll>See all</SeeAll></Link>}
      />

      <ContentRow
        icon={<Film className="w-6 h-6" />}
        title="Trending"
        accent="Movies"
        items={trendingMovies}
        loading={moviesLoading}
        onSelect={openOverview}
        cta={<Link to="/movies"><SeeAll>See all</SeeAll></Link>}
      />

      <ContentRow
        icon={<BookOpen className="w-6 h-6" />}
        title="Trending"
        accent="Manga"
        items={trendingManga}
        loading={mangaLoading}
        onSelect={openOverview}
        cta={<Link to="/manga"><SeeAll>See all</SeeAll></Link>}
      />
    </div>
  );
}
