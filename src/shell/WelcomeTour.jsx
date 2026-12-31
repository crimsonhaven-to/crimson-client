import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, CalendarDays, ChevronLeft, ChevronRight, Crown, Gift, Heart, Music, Palette, Puzzle, Search, SlidersHorizontal, Sparkles, Tv, X } from 'lucide-react';
import { HOSTED_IN } from '../api/config';
import { usePublicConfig } from '../api/client';
import { useLumiStatus } from '../lumi/hooks';
import { useThemedAsset } from '../account/theme';
import { useTvEnabled, useTvLayer } from '../tv';

// Shown once per login; the trigger lives in App.jsx. A step with `when` appears only
// if that feature is live for this viewer, so the tour never points at a missing door.
const STEPS = [
  {
    icon: Crown,
    title: 'Welcome to the Haven',
    body: () => (
      <>
        Ahh… a fresh pulse graces my sanctuary. I am <strong className="text-crimson-50">Luminas Crimsonveil</strong>,
        eternal curator of this place. Lean close, darling~. Let me unveil the little delights woven into your
        <span className="text-crimson-400 font-bold"> crimsonhaven</span> before you lose yourself in the dark.
      </>
    ),
  },
  {
    icon: Tv,
    title: 'Built for Your Remote',
    when: ({ tv }) => tv,
    body: () => (
      <>
        Move across rows and menus with the arrow keys, press <strong className="text-crimson-50">OK</strong> to select,
        and press <strong className="text-crimson-50">Back</strong> to close a panel or return to the previous screen.
        Whenever you open a text field, your TV&apos;s system keyboard steps in for typing.
      </>
    ),
  },
  {
    icon: Search,
    title: 'Summon Anything',
    body: ({ liveTvEnabled, localEnabled }) => (
      <>
        Whisper a name into the search and I shall conjure it: anime, mortal shows and cinema alike. Crave a grander
        hunt? <strong className="text-crimson-50">Anime</strong>, <strong className="text-crimson-50">Shows</strong>,{' '}
        <strong className="text-crimson-50">Movies</strong> and <strong className="text-crimson-50">Manga</strong> each keep
        their own hall above, and manga is read right here, chapter by chapter.
        {liveTvEnabled && <> <strong className="text-crimson-50">Live TV</strong> streams channels as they air.</>}
        {localEnabled && <> The <strong className="text-crimson-50">Local</strong> vault holds this castle&apos;s own library.</>}
        {' '}And the rows on the home page? Picked from what you have already savoured.
      </>
    ),
  },
  {
    icon: SlidersHorizontal,
    title: 'Streams That Bend to Your Will',
    body: ({ tv }) => (tv ? (
      <>
        Each tale is drawn from many sources and I serve the swiftest first; open the player controls to switch sources
        or captions. <strong className="text-crimson-50">Auto-Next</strong> carries you into the following episode. In{' '}
        <strong className="text-crimson-50">Preferences</strong>, pick your preferred language,{' '}
        <strong className="text-crimson-50">Dubbed</strong> or <strong className="text-crimson-50">Subbed</strong>, and
        subtitle languages, or check app updates and device storage.
      </>
    ) : (
      <>
        Each tale is drawn from many sources and I serve the swiftest first; the gear in the player lets you switch.
        I skip the intro and outro at a touch, and <strong className="text-crimson-50">Auto-Next</strong> carries you into
        the following episode. In <strong className="text-crimson-50">Preferences</strong>, name your tongue,{' '}
        <strong className="text-crimson-50">Dubbed</strong> or <strong className="text-crimson-50">Subbed</strong>, and your
        subtitle languages; I remember them on every device you haunt.
      </>
    )),
    cta: { label: 'Open Preferences', to: '/settings' },
  },
  {
    icon: Heart,
    title: 'Curate Your Collections',
    body: ({ tv }) => (tv ? (
      <>
        Build as many <strong className="text-crimson-50">Watchlists</strong> as your heart desires, reorder them with
        your remote, and keep a title in more than one list. Step away mid-episode without a care:{' '}
        <strong className="text-crimson-50">Continue Watching</strong> on the home screen and your{' '}
        <strong className="text-crimson-50">History</strong> hold your place to the very second.
      </>
    ) : (
      <>
        Build as many <strong className="text-crimson-50">Watchlists</strong> as your heart desires, sort them by hand, and
        let a single jewel rest in many at once. Export them, import them; they are forever yours. And slip away
        mid-tale without a care: your <strong className="text-crimson-50">History</strong> holds your place to the very second.
      </>
    )),
  },
  {
    icon: CalendarDays,
    title: 'Never Miss a Night',
    isNew: true,
    body: () => (
      <>
        The <strong className="text-crimson-50">Calendar</strong> shows when every airing episode arrives, in your own hours.
        <strong className="text-crimson-50"> Follow</strong> a title and I shall mark it for you, and send word by email the
        moment a new episode lands, once your address is verified.
      </>
    ),
    cta: { label: 'Open the Calendar', to: '/calendar' },
  },
  {
    icon: Music,
    title: 'A Song for the Dark',
    isNew: true,
    when: ({ musicEnabled }) => musicEnabled,
    body: ({ tv }) => (tv ? (
      <>
        <strong className="text-crimson-50">Music</strong> now sings in the Haven. Browse your playlists or build new
        ones by searching, let songs <strong className="text-crimson-50">crossfade</strong> into one another, and keep
        playback controls within reach on the mini-player along the bottom edge.
      </>
    ) : (
      <>
        <strong className="text-crimson-50">Music</strong> now sings in the Haven. Bring your Spotify playlists or a CSV, or
        build your own by searching. Let songs <strong className="text-crimson-50">crossfade</strong> into one another,
        and download whole playlists to play with no signal at all, lock screen and all.
      </>
    )),
    cta: { label: 'Open Music', to: '/music' },
  },
  {
    icon: Puzzle,
    title: 'The Crimson Companion',
    when: ({ tv }) => !tv,
    body: () => (
      <>
        My <strong className="text-crimson-50">Companion</strong> for Chrome and Firefox lets your own browser fetch the
        sources, straight from your connection, so more of them answer and they answer faster. It takes but a
        moment to claim.
      </>
    ),
    cta: { label: 'Claim the Companion', to: '/extension' },
  },
  {
    icon: Palette,
    title: 'Make It Yours',
    isNew: true,
    body: ({ tv }) => (tv ? (
      <>
        Dress the Haven in another <strong className="text-crimson-50">theme</strong> (a certain catgirl has her own~), or
        toggle <strong className="text-crimson-50">Lite Background</strong> in Preferences to keep motion gentle on your
        TV hardware.
      </>
    ) : (
      <>
        Dress the Haven in another <strong className="text-crimson-50">theme</strong> (a certain catgirl has her own~), or
        calm the background on gentler devices. Turn on{' '}
        <strong className="text-crimson-50">Discord Presence</strong> in Preferences to show friends where you
        browse and what you watch, read, or listen to.
      </>
    )),
    cta: { label: 'Open Preferences', to: '/settings' },
  },
  {
    icon: Gift,
    title: 'Your Year in Crimson',
    isNew: true,
    body: ({ musicEnabled, tv }) => (tv ? (
      <>
        Every tale you finish, I remember. <strong className="text-crimson-50">Crimson Wrapped</strong> lays your year
        bare: where your hours went, your favourite genres, your longest streak{musicEnabled ? ', and the songs you could not stop playing' : ''}.
        Open it anytime from the Account menu in the top bar.
      </>
    ) : (
      <>
        Every tale you finish, I remember. <strong className="text-crimson-50">Crimson Wrapped</strong> lays your year
        bare: where your hours went, your favourite genres, your longest streak{musicEnabled ? ', and the songs you could not stop playing' : ''}.
        Find it in your account menu, up in the corner.
      </>
    )),
    cta: { label: 'Open Wrapped', to: '/wrapped' },
  },
  {
    icon: Bot,
    title: 'Whisper to Me',
    when: ({ lumiAvailable }) => lumiAvailable,
    body: ({ tv }) => (tv ? (
      <>
        You are among the few I speak with directly, darling~. Ask me for something to watch, and I shall find it and
        start it for you whenever Lumi chat is enabled for your account.
      </>
    ) : (
      <>
        You are among the few I speak with directly, darling~. Summon me from the corner of any page, ask for something
        to watch, and I shall find it and start it for you.
      </>
    )),
  },
  {
    icon: Sparkles,
    title: 'The Night Is Yours',
    body: ({ tv }) => (tv ? (
      <>
        Enough secrets for one evening. Your profile, Preferences and sign-out wait in the Account menu along the top
        bar whenever you wish to wander back. Now, go. Lose yourself beautifully. And do rest easy: your data slumbers
        safely in {HOSTED_IN}.
      </>
    ) : (
      <>
        Enough secrets for one evening. Your account, your sessions and a full export of your data wait in your
        account menu, up in the corner, whenever you wish to wander back. Now, go. Lose yourself beautifully. And do rest easy: your
        data slumbers safely in {HOSTED_IN}.
      </>
    )),
  },
];

const WelcomeTour = ({ musicEnabled, onClose }) => {
  const tv = useTvEnabled();
  const { live_tv_enabled: liveTvEnabled, local_library_enabled: localEnabled } = usePublicConfig();
  const lumiAvailable = !!useLumiStatus()?.available;
  const features = { musicEnabled, liveTvEnabled, localEnabled, lumiAvailable, tv };
  const steps = STEPS.filter((s) => !s.when || s.when(features));
  const [step, setStep] = useState(0);
  const panelRef = useRef(null);
  const navigate = useNavigate();
  const lumiAvatar = useThemedAsset('lumi_avatar');
  const safeStep = Math.min(step, steps.length - 1);
  const isFirst = safeStep === 0;
  const isLast = safeStep === steps.length - 1;
  const current = steps[safeStep];
  const Icon = current.icon;

  const close = useCallback(() => onClose?.(), [onClose]);

  useTvLayer(panelRef, { onClose: close });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // On TV, the focus engine owns arrows and Back (Escape) inside the active layer,
  // so skipping this listener prevents arrows from both moving focus and stepping.
  useEffect(() => {
    if (tv) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' && safeStep < steps.length - 1) setStep((s) => s + 1);
      else if (e.key === 'ArrowLeft' && safeStep > 0) setStep((s) => s - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [close, safeStep, steps.length, tv]);

  const goToCta = () => {
    close();
    if (current.cta) navigate(current.cta.to);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex overflow-y-auto px-3 py-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 bg-crimson-950/80 backdrop-blur-md"
      onClick={close}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to CrimsonHaven"
        className="cp-rise relative m-auto w-full max-w-lg bg-[var(--canvas)] border border-[var(--edge)] shadow-[0_30px_100px_rgba(0,0,0,0.8)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-24 -right-24 w-56 h-56 bg-crimson-500/10 blur-[90px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-28 -left-20 w-56 h-56 bg-crimson-600/5 blur-[90px] rounded-full pointer-events-none" />

        <div data-tv-row="tour-close" className="absolute top-5 right-5 z-10">
          <button
            type="button"
            data-tv-id="tour-close"
            onClick={close}
            aria-label="Close"
            className="p-2 rounded-xl text-crimson-400 hover:text-white hover:bg-crimson-900/40 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative z-[1] p-5 sm:p-9 space-y-6">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={lumiAvatar}
                alt="Luminas Crimsonveil"
                className="w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-crimson-500/40 shadow-[0_0_30px_rgba(255,0,60,0.25)]"
              />
              <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-crimson-500 border-2 border-crimson-950 shadow-[0_0_10px_rgba(255,0,60,0.7)]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base text-crimson-50 tracking-tight truncate">Luminas Crimsonveil</h3>
                <Crown className="w-3.5 h-3.5 text-crimson-500 shrink-0" />
              </div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-crimson-400 mt-0.5">
                {isFirst ? "The Queen's Welcome" : `Rite ${safeStep} of ${steps.length - 1}`}
              </p>
            </div>
            {current.isNew && (
              <span className="ml-auto px-3 py-1 bg-crimson-500 rounded-full text-[11px] font-black uppercase tracking-[0.2em] text-white animate-pulse">
                New
              </span>
            )}
          </div>

          <div key={safeStep} className="relative cp-rise">
            <div className="absolute -top-1.5 left-6 w-3.5 h-3.5 rotate-45 bg-crimson-900/40 border-l border-t border-crimson-800/70" />
            <div className="relative rounded-3xl rounded-tl-lg bg-crimson-900/30 border border-crimson-800/70 p-5 sm:p-6 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-9 h-9 rounded-2xl bg-crimson-600/15 border border-crimson-500/25 shrink-0">
                  <Icon className="w-[18px] h-[18px] text-crimson-400 drop-shadow-[0_0_8px_rgba(255,0,60,0.5)]" />
                </span>
                <h2 className="display-heading text-xl sm:text-2xl text-crimson-50">
                  {current.title}
                </h2>
              </div>
              <p className="text-sm sm:text-[15px] text-crimson-100/75 leading-relaxed font-medium">
                {current.body(features)}
              </p>
              {current.cta && (
                <div data-tv-row="tour-cta">
                  <button
                    type="button"
                    data-tv-id="tour-cta"
                    onClick={goToCta}
                    className="inline-flex items-center gap-2 mt-1 px-5 py-2.5 rounded-2xl bg-crimson-600/10 border border-crimson-500/30 text-crimson-300 hover:text-white hover:bg-crimson-600/20 transition-all text-[11px] font-black uppercase tracking-widest"
                  >
                    {current.cta.label} <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 pt-1">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                tabIndex={tv ? -1 : undefined}
                onClick={() => setStep(i)}
                aria-label={`Go to step ${i + 1}`}
                className={`h-1.5 skew-x-[-25deg] transition-all duration-300 ${
                  i === safeStep ? 'w-7 bg-crimson-500' : 'w-1.5 bg-crimson-900 hover:bg-crimson-700'
                }`}
              />
            ))}
          </div>

          <div data-tv-row="tour-actions" className="flex items-center justify-between gap-4 pt-1">
            <button
              type="button"
              data-tv-id="tour-prev"
              onClick={() => (isFirst ? close() : setStep((s) => Math.max(0, s - 1)))}
              className="flex items-center gap-2 px-2 py-3 text-[11px] font-black uppercase tracking-widest text-crimson-500 hover:text-crimson-300 transition-colors"
            >
              {isFirst ? 'Skip the pleasantries' : (<><ChevronLeft className="w-4 h-4" /> Back</>)}
            </button>
            <button
              type="button"
              data-tv-id="tour-next"
              data-tv-default
              onClick={() => (isLast ? close() : setStep((s) => Math.min(steps.length - 1, s + 1)))}
              className="flex items-center gap-2 px-5 py-3.5 action"
            >
              {isLast ? (<>Enter the Haven <Sparkles className="w-4 h-4" /></>) : (<>Next <ChevronRight className="w-4 h-4" /></>)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WelcomeTour;
