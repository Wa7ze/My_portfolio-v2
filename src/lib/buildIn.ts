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
/**
 * Touch phones: at most this many units build at once; the rest of a batch waits for a slot. A fling
 * can bring a dozen pieces in together, and every running build is a set of GPU layers (iPhone
 * Safari closes when there are too many; user report 2026-12-07).
 */
const PHONE_LIVE = 4;
const phone = () => window.matchMedia('(pointer: coarse)').matches;
const live = new Set<HTMLElement>();
const queue: HTMLElement[] = [];

/** Per-unit indexes: `--bc` per list item, `--bk` per direct child (the decode lines). */
function index(unit: HTMLElement) {
  unit
    .querySelectorAll<HTMLElement>('li')
    .forEach((li, k) => li.style.setProperty('--bc', String(Math.min(k, MAX_ITEM))));
  [...unit.children].forEach((c, k) =>
    (c as HTMLElement).style.setProperty('--bk', String(Math.min(k, MAX_LINE))),
  );
}

/** A unit has finished: plain again (no state, no inline values left to hold a layer). */
function settle(u: HTMLElement) {
  u.dataset.bu = 'done';
  u.style.removeProperty('--bi');
  live.delete(u);
  near?.unobserve(u);
  u.removeAttribute('data-bnear');
  io?.unobserve(u);
}

function finish(u: HTMLElement) {
  settle(u);
  // The next waiting unit takes the slot; ones that have left the screen meanwhile just appear.
  for (let next = queue.shift(); next; next = queue.shift()) {
    if (visible(next)) {
      start(next, 0);
      break;
    }
    settle(next);
  }
}

function start(u: HTMLElement, i: number) {
  u.style.setProperty('--bi', String(Math.min(i, MAX_BATCH)));
  u.dataset.bu = 'run';
  live.add(u);
  // The Experience timeline line draws once its first entry starts.
  const section = u.closest<HTMLElement>('[data-build]');
  if (section && section.dataset.bline === 'ready') {
    section.dataset.bline = 'run';
    // Its draw (1.95s) over: no finished animation left holding a layer (the line rests hidden).
    window.setTimeout(() => {
      if (section.dataset.bline === 'run') section.dataset.bline = 'done';
    }, 2100);
  }
  window.clearTimeout(timers.get(u));
  timers.set(
    u,
    window.setTimeout(() => finish(u), LENGTH + i * 160),
  );
}

/** Starts a batch of units (in reading order), staggered among themselves only. */
function runBatch(units: HTMLElement[]) {
  const cap = phone() ? PHONE_LIVE : Infinity;
  units
    .filter((u) => u.dataset.bu === 'ready' && !queue.includes(u))
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .forEach((u, i) => {
      if (live.size >= cap) queue.push(u);
      else start(u, i);
    });
}

/** On screen: its top has come 20% up the viewport (and it has not scrolled away above). */
const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight * 0.8 && r.bottom > 0;
};

let io: IntersectionObserver | null = null;
/**
 * Near the screen: only these skeletons pulse. A pulse is a running animation, and every running
 * animation is a GPU layer; ~50 skeletons pulsing off screen closed Safari on iPhone.
 */
let near: IntersectionObserver | null = null;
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
    near = new IntersectionObserver(
      (entries) => {
        for (const e of entries) (e.target as HTMLElement).toggleAttribute('data-bnear', e.isIntersecting);
      },
      { rootMargin: '25% 0px' },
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
        near.observe(unit);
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
    live.delete(u);
    const q = queue.indexOf(u);
    if (q >= 0) queue.splice(q, 1);
    u.dataset.bu = 'ready';
    io?.observe(u);
    near?.observe(u);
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
