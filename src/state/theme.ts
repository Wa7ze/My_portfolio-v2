import { useSyncExternalStore } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/**
 * Dark / light theme (STORY.md "Color system"): dark by default, the choice remembered in
 * localStorage. index.html applies the saved theme before first paint (no flash); this module
 * keeps <html data-theme>, color-scheme and <meta name="theme-color"> in sync when it changes.
 */
export type ThemeMode = 'dark' | 'light';

export const THEME_KEY = 'theme';
/** Browser UI colour per theme (= base-0 in theme.css). */
const META_COLOR: Record<ThemeMode, string> = { dark: '#0A0A0C', light: '#FAF8F5' };

const listeners = new Set<() => void>();

function read(): ThemeMode {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/**
 * Switches the theme as a fade (user request 2026-12-07): the whole page, story art and grid canvas
 * included, cross-fades from the old theme into the new one (a view transition; its timing is in
 * global.css). Instant without view transitions, under reduced motion, or during a language morph.
 */
export function setTheme(mode: ThemeMode): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const calm =
    !doc.startViewTransition || prefersReducedMotion() || document.documentElement.dataset.morphing === 'on';
  if (calm) applyTheme(mode);
  else doc.startViewTransition(() => applyTheme(mode));
}

function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  if (mode === 'light') root.dataset.theme = 'light';
  else delete root.dataset.theme;
  root.style.colorScheme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[mode]);
  try {
    window.localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Storage blocked (private mode): the choice lasts for this page only.
  }
  listeners.forEach((l) => l());
}

export function useTheme(): [ThemeMode, (mode: ThemeMode) => void] {
  const mode = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => 'dark' as ThemeMode,
  );
  return [mode, setTheme];
}
