import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { site } from '../content/site';
import { ui, type UiStrings } from '../content/strings';
import type { Locale } from '../content/types';
import { morphLocale } from '../lib/localeMorph';

interface LocaleContextValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  t: UiStrings;
  setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export const LOCALE_KEY = 'locale';

/** The saved language (index.html applies it to <html lang dir> before the first paint). */
function savedLocale(): Locale {
  try {
    return window.localStorage.getItem(LOCALE_KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

/**
 * EN/AR switch, remembered in localStorage like the theme (user decision 2026-12-07; the legacy site
 * reset to English on every load). Arabic flips the whole document to RTL via <html dir="rtl">.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(savedLocale);
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  // A layout effect: the switch animation (lib/localeMorph.ts) measures the new layout right after
  // the commit, so <html lang dir> must already be set by then.
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    document.title = locale === 'ar' ? site.titleAr : site.title;
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale) => {
    // The live language is on <html lang> (set by the layout effect above).
    const now: Locale = document.documentElement.lang === 'ar' ? 'ar' : 'en';
    if (next === now) return;
    try {
      window.localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // Storage blocked (private mode): the choice lasts for this page only.
    }
    // The content glides to its new places, its words glitch into the other language, and the story
    // swings round to its mirrored side (lib/localeMorph.ts).
    void morphLocale(() => flushSync(() => setLocaleState(next)), now === 'ar');
  }, []);
  const value = useMemo(() => ({ locale, dir, t: ui[locale], setLocale }) as const, [locale, dir, setLocale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used inside LocaleProvider');
  return ctx;
}
