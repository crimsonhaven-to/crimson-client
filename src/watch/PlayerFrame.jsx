// Edge to edge on an upright phone (the -mx-8 cancels the shell's and the page's
// padding, 2rem together below sm), and the whole screen once the phone is turned
// sideways, like a native video app. Isolated, so the player's own overlays never
// rise above the sticky top bar the page scrolls under.
export default function PlayerFrame({ ref, children }) {
  return (
    <div
      ref={ref}
      data-player-frame=""
      className="relative isolate aspect-video w-full overflow-hidden bg-black rounded-3xl border border-crimson-900/60 shadow-[0_30px_100px_rgba(0,0,0,0.8)] max-sm:-mx-8 max-sm:w-auto max-sm:rounded-none max-sm:border-x-0 phone-landscape:fixed phone-landscape:inset-0 phone-landscape:z-[90] phone-landscape:m-0 phone-landscape:w-auto phone-landscape:aspect-auto phone-landscape:rounded-none phone-landscape:border-0 [&:fullscreen]:rounded-none [&:fullscreen]:border-0"
    >
      {children}
    </div>
  );
}
