/** Reduced-motion helpers. Read once at startup; the media query rarely changes mid-session. */
const query = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/**
 * Phone lite (user decision 2026-12-07, a stopgap until the phone version is designed): touch screens
 * narrower than 1024px get the content without the story and without motion (the story crashed
 * Safari on iPhone). Read once at load; index.html sets <html data-lite> before the first paint.
 */
const phone =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 1023px)').matches;

export function isPhoneLite(): boolean {
  return phone;
}

/** Reduced motion: the visitor's setting, or phone lite (every reduced-motion path applies). */
export function prefersReducedMotion(): boolean {
  return phone || (query?.matches ?? false);
}

/** Legacy Motion tokens (lib/core/tokens.dart), in ms. */
export const MOTION = {
  handshake: 300,
  ping: 600,
  badgeFloat: 800,
  navScrollMin: 700,
  navScrollMax: 1100,
  reveal: 500,
  teardownStep: 380,
  keepAlive: 1000,
  reducedNav: 200,
} as const;

export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
