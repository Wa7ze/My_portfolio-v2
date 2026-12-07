import { preloadLocaleFonts } from '../../lib/localeMorph';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { navSections } from '../../content/sections';
import { wire } from '../../content/strings';
import { LOCALES, type SectionId } from '../../content/types';
import { toggleTerminal } from '../../lib/events';
import { goToSection } from '../../lib/navigation';
import { useLocale } from '../../state/locale';
import { useScrollState } from '../../state/scrollStore';
import { useTheme } from '../../state/theme';
import { CloseIcon, MenuIcon, MoonIcon, SunIcon } from '../ui/Icons';

const LONG_PRESS_MS = 500;

/**
 * Fixed top nav (legacy lib/navigation/nav_bar.dart): brand text ("Life of a Request", localized; was `<mm/>`) (click → home, long-press →
 * hidden terminal), section links with an active underline bound to scroll position, and the
 * EN/AR switch. Under 768px it collapses into a hamburger + dropdown sheet.
 */
export function NavBar() {
  const { t, locale, setLocale } = useLocale();
  const active = useScrollState((s) => s.active);
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useTheme();
  const light = theme === 'light';
  const pressTimer = useRef(0);
  const longPressed = useRef(false);

  // Close the mobile sheet on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function navigate(e: MouseEvent, id: SectionId) {
    e.preventDefault();
    setOpen(false);
    goToSection(id);
  }

  const activeNav = active === 'footer' ? 'contact' : active;

  const localeSwitch = (
    <div role="group" aria-label={t.language} className="flex gap-1.5">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={locale === l}
          onClick={() => setLocale(l)}
          // Its faces start loading before the click, so the switch never waits for them.
          onPointerEnter={() => void preloadLocaleFonts(l)}
          onFocus={() => void preloadLocaleFonts(l)}
          className={`rounded-sm border px-2.5 py-1 label-mono transition-colors ${
            locale === l
              ? 'border-neon bg-neon text-on-neon'
              : 'border-edge-strong text-fg-2 hover:border-neon hover:text-neon'
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  // Theme toggle (STORY.md "Color system"): dark by default, remembered. Shown in the bar at every width.
  const themeToggle = (
    <button
      type="button"
      data-theme-toggle
      aria-pressed={light}
      aria-label={light ? t.themeToDark : t.themeToLight}
      title={light ? t.themeToDark : t.themeToLight}
      onClick={() => setTheme(light ? 'dark' : 'light')}
      className="grid size-11 shrink-0 place-items-center rounded-md border border-edge-strong text-xl text-neon transition-[border-color] hover:border-neon hover:shadow-glow-cyan"
    >
      {light ? <MoonIcon /> : <SunIcon />}
    </button>
  );

  return (
    <header data-intro-hide className="fixed inset-x-0 top-0 z-nav">
      <div className="nav-neon border-b border-edge bg-base-0/70 px-5 backdrop-blur-[var(--blur-nav)] sm:px-8">
        <div className="mx-auto flex h-16 max-w-content items-center gap-3 sm:gap-6 lg:h-[4.5rem] lg:max-w-none">
          <a
            href="#home"
            aria-label={wire.a11y.homeLink}
            onClick={(e) => {
              if (longPressed.current) {
                e.preventDefault();
                longPressed.current = false;
                return;
              }
              navigate(e, 'home');
            }}
            onPointerDown={() => {
              longPressed.current = false;
              pressTimer.current = window.setTimeout(() => {
                longPressed.current = true;
                toggleTerminal();
              }, LONG_PRESS_MS);
            }}
            onPointerUp={() => window.clearTimeout(pressTimer.current)}
            onPointerLeave={() => window.clearTimeout(pressTimer.current)}
            onContextMenu={(e) => longPressed.current && e.preventDefault()}
            className="brand-neon font-neon text-brand whitespace-nowrap text-fg select-none"
          >
            <span
              className="me-2 inline-block size-2 rounded-pill bg-warm align-middle shadow-glow-amber"
              aria-hidden="true"
            />
            {t.brand}
          </a>

          <nav aria-label={wire.a11y.primaryNav} className="ms-auto hidden md:block">
            <ul className="flex items-center gap-1 lg:gap-2">
              {navSections.map((s) => {
                const isActive = activeNav === s.id;
                return (
                  <li key={s.id}>
                    <a
                      href={`#${s.hash}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={(e) => navigate(e, s.id)}
                      className={`group relative block px-2.5 py-2 text-[0.9rem] transition-colors lg:px-3 ${
                        isActive ? 'font-semibold text-neon' : 'text-fg-2 hover:text-fg'
                      }`}
                    >
                      {s.navKey && t.nav[s.navKey]}
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 -bottom-0.5 mx-auto h-0.5 w-4 rounded-pill transition-transform duration-150 ${
                          isActive ? 'scale-x-100 bg-neon' : 'scale-x-0 bg-fg-3 group-hover:scale-x-100'
                        }`}
                      />
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="hidden md:block">{localeSwitch}</div>
          <div className="ms-auto md:ms-0">{themeToggle}</div>

          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t.closeMenu : t.openMenu}
            onClick={() => setOpen((o) => !o)}
            className="grid size-11 place-items-center rounded-md text-2xl text-fg md:hidden"
          >
            {open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className="border-b border-edge bg-base-0/95 backdrop-blur-xl md:hidden">
          <nav aria-label={wire.a11y.primaryNav} className="px-5 py-3">
            <ul>
              {navSections.map((s) => {
                const isActive = activeNav === s.id;
                return (
                  <li key={s.id}>
                    <a
                      href={`#${s.hash}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={(e) => navigate(e, s.id)}
                      className={`block rounded-sm px-3 py-3 text-lead ${
                        isActive ? 'font-semibold text-neon' : 'text-fg'
                      }`}
                    >
                      {s.navKey && t.nav[s.navKey]}
                    </a>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 flex items-center justify-end border-t border-edge pt-4 pb-2">
              {localeSwitch}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
