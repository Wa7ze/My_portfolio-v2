import { afterIntro } from './introSignal';
import { prefersReducedMotion } from './motion';

/*
 * Section build-ins (user requests 2026-12-06). Every piece of a section (each panel, and each loose
 * heading tagged `data-bi-unit`) builds on its own, once per visit, when it is actually on screen,
 * and again when the nav jumps to its section. A SKELETON first (the panel shell with placeholder
 * bars, held long enough to be seen), then the real content builds over it in its section's own
 * style. The motion lives in CSS (global.css "Section build-ins"), keyed on the section's
 * `data-build` (the style) and each unit's `data-bu` (ready → run → done). The content is always in
 * the DOM; without JS or under reduced motion no state is ever set, so it is plain. Transforms,
 * opacity and clip-path only: nothing moves the layout.
 */
const STYLES: Record<string, string> = {
  about: 'decode',
  skills: 'load',
  projects: 'deal',
  approach: 'stack',
  experience: 'timeline',
  contact: 'power',
  footer: 'fin',
};
/** The longest unit build with its last stagger (ms); then the unit is plain again. */
const LENGTH = 2800;
/** Stagger caps: units starting together, and lines / items inside a unit. */
const MAX_BATCH = 6;
const MAX_ITEM = 10;
const MAX_LINE = 8;

const UNITS = '.panel, [data-bi-unit]';
const timers = new Map<HTMLElement, number>();

/** Per-unit indexes: `--bc` per list item, `--bk` per direct child (the decode lines). */
function index(unit: HTMLElement) {
  unit
    .querySelectorAll<HTMLElement>('li')
    .forEach((li, k) => li.style.setProperty('--bc', String(Math.min(k, MAX_ITEM))));
  [...unit.children].forEach((c, k) =>
    (c as HTMLElement).style.setProperty('--bk', String(Math.min(k, MAX_LINE))),
  );
}

/** Starts a batch of units (in reading order), staggered among themselves only. */
function runBatch(units: HTMLElement[]) {
  units
    .filter((u) => u.dataset.bu === 'ready')
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .forEach((u, i) => {
      u.style.setProperty('--bi', String(Math.min(i, MAX_BATCH)));
      u.dataset.bu = 'run';
      // The Experience timeline line draws once its first entry starts.
      const section = u.closest<HTMLElement>('[data-build]');
      if (section && section.dataset.bline !== 'run') section.dataset.bline = 'run';
      window.clearTimeout(timers.get(u));
      timers.set(
        u,
        window.setTimeout(() => (u.dataset.bu = 'done'), LENGTH + i * 160),
      );
    });
}

/** On screen: its top has come 20% up the viewport (and it has not scrolled away above). */
const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight * 0.8 && r.bottom > 0;
};

let io: IntersectionObserver | null = null;
let started = false;

/** Visible at all (any part on screen). */
const visible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.bottom > 0;
};

/**
 * Once the page rests (no scroll for IDLE_MS), every piece still waiting that is visible at all
 * builds: a piece that stopped just below the 80% line (after a nav jump, or a short scroll) is
 * plainly on screen and must not stay a skeleton.
 */
const IDLE_MS = 450;
let idleTimer = 0;
function buildVisibleWhenIdle() {
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    const waiting = [...document.querySelectorAll<HTMLElement>('[data-bu="ready"]')].filter(visible);
    if (waiting.length) runBatch(waiting);
  }, IDLE_MS);
}

/** Arms the build-ins once the intro has handed over (App.tsx). */
export function startBuildIns(): void {
  if (started || prefersReducedMotion() || !('IntersectionObserver' in window)) return;
  started = true;
  afterIntro(() => {
    // A unit builds when its top passes 80% of the viewport height.
    io = new IntersectionObserver(
      (entries) => {
        const ready = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .filter((el) => el.dataset.bu === 'ready');
        if (ready.length) runBatch(ready);
      },
      { rootMargin: '0px 0px -20% 0px' },
    );
    window.addEventListener('scroll', buildVisibleWhenIdle, { passive: true });
    buildVisibleWhenIdle();
    for (const [id, style] of Object.entries(STYLES)) {
      const section = document.getElementById(id);
      if (!section) continue;
      section.dataset.build = style;
      section.dataset.bline = 'ready';
      for (const unit of section.querySelectorAll<HTMLElement>(UNITS)) {
        index(unit);
        unit.dataset.bu = 'ready';
        io.observe(unit);
      }
    }
  });
}

/** Replays a section's build after a nav jump to it, once the page has stopped scrolling. */
export function replayBuild(id: string): void {
  const section = document.getElementById(id);
  if (!section?.dataset.build) return;
  const units = [...section.querySelectorAll<HTMLElement>(UNITS)];
  for (const u of units) {
    window.clearTimeout(timers.get(u));
    u.dataset.bu = 'ready';
  }
  section.dataset.bline = 'ready';
  let settle = 0;
  const onScroll = () => {
    window.clearTimeout(settle);
    settle = window.setTimeout(done, 160);
  };
  const done = () => {
    window.removeEventListener('scroll', onScroll);
    // The units in view build now; the rest build as they arrive (the observer, still `ready`), or
    // once the page rests if they are visible at all.
    runBatch(units.filter(onScreen));
    buildVisibleWhenIdle();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  settle = window.setTimeout(done, 400);
}
