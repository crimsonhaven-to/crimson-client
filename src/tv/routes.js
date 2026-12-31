// Routes that fill the whole panel on a TV: no navbar, no frame padding, and
// controls that respect the overscan margin inside the player itself.
export const TV_BLEED_PATTERNS = [
  /^\/watch\//,
  /^\/watch-show\//,
  /^\/watch-movie\//,
  /^\/watch-local\//,
  /^\/watch-live\//,
  /^\/downloads\/watch\//,
  /^\/music\/now/,
];

export function isWatchRoute(pathname) {
  return TV_BLEED_PATTERNS.some(pattern => pattern.test(pathname));
}
