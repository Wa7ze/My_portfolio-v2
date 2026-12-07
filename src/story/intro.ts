import { setGroundView } from '../lib/ground';
import { gsap, ScrollTrigger } from '../lib/gsap';
import { signalIntroDone } from '../lib/introSignal';
import { getLenis } from '../lib/smoothScroll';
import { refreshScrollStore } from '../state/scrollStore';
import { armStateOf } from './lib/armSolver';
import { signPowerOn } from './parts/neon';
import { handInit, handTo } from './parts/rig';
import { CLIENT_BULB } from './parts/rooms';
import { CLIENT_RIG } from './scenes/s0-idea';
import { currentFrame } from './layout';
import { FOCAL_CX, FOCAL_CY, STAGE_IDS } from './world';

/**
 * Section 0, part A: the on-load intro (time-based, ~3s; STORY.md).
 *   dark screen → the bulb flickers off/on, then lights up and its amber glow blooms →
 *   the camera zooms out from the bulb, revealing the client at the desk → site content fades in.
 * Arms (subtle): one hand on the chin, thinking, the other on the desk; as the bulb lights, the chin
 * hand lifts a little with the index finger slightly raised (a small "aha"), then settles on the desk.
 * Scroll is locked with lenis.stop() while it plays; any scroll attempt skips to the end.
 * The markup's default state IS the final frame, so skipping or never playing is always safe.
 */
const BULB = `${CLIENT_BULB.x} ${CLIENT_BULB.y}`;
/** The S0 neon sign (STORY.md "Neon signs": IDEA) powers on as the zoom-out reveals the room. */
const SIGN = 's0-sign';
const SIGN_LIT = `#${SIGN}-lit`;
const SCROLL_KEYS = new Set([' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);

export interface Intro {
  /** Starts the intro once the boot loader is gone. */
  start: () => void;
  /** Jumps to the final frame and releases scroll (idempotent). */
  skip: () => void;
  kill: () => void;
}

/**
 * Whether the intro should play: every load starts at the top (index.html sets
 * history.scrollRestoration = 'manual'), so it plays on every load and refresh, deep links included
 * (their section is visited after it: lib/navigation goToInitialHash). Not if the visitor already
 * scrolled while the boot loader was up.
 */
export function shouldPlayIntro(): boolean {
  return window.scrollY < 2;
}

/** The bulb's screen point: the intro zoom's fixed point (its svgOrigin), mapped by the layout frame. */
function bulbOnScreen(): { x: number; y: number } {
  const f = currentFrame();
  if (!f) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const m = f.rtl ? -1 : 1;
  return {
    x: (f.area.x0 + f.area.x1) / 2 + m * f.pxPerUnit * (CLIENT_BULB.x - FOCAL_CX),
    y: (f.area.y0 + f.area.y1) / 2 + f.pxPerUnit * (CLIENT_BULB.y - FOCAL_CY),
  };
}

/** The ground's grid zooms with the room (the walls ARE the grid). */
function groundZoom(z: number) {
  const b = bulbOnScreen();
  setGroundView({ zoom: z, zx: b.x, zy: b.y });
}

export function createIntro(): Intro {
  const root = document.documentElement;
  // Every band carries an intro-zoom group (StoryStage): they zoom together.
  const zoom = '[data-intro-zoom]';
  const dark = `#${STAGE_IDS.introDark}`;
  const lit = '#s0-bulb-lit';
  const glow = '#s0-bulb-glow';
  const halo = '#s0-bulb-halo';

  // Initial frame: dark, zoomed in on an unlit bulb (the thinking client just below it), content hidden.
  root.dataset.intro = 'playing';
  gsap.set(zoom, { scale: 2.4, svgOrigin: BULB });
  groundZoom(2.4);
  const zoomEl = document.querySelector(zoom);
  const syncZoom = () => groundZoom(zoomEl ? Number(gsap.getProperty(zoomEl, 'scale')) : 1);
  gsap.set(dark, { opacity: 0.94 });
  gsap.set([lit, glow, halo, SIGN_LIT], { opacity: 0 });
  gsap.set(halo, { scale: 0.3, svgOrigin: BULB });
  // Thinking: one hand on the chin, the other on the desk (the arm solver keeps them in contact).
  const hand = armStateOf(CLIENT_RIG, 'N');
  if (hand) Object.assign(hand, { from: 'chin', to: 'chin', t: 1, lift: 0 });
  handInit(CLIENT_RIG, 'N', 'rest');

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    root.dataset.intro = 'done';
    groundZoom(1);
    getLenis()?.start();
    removeListeners();
    signalIntroDone();
    // Once the content transition is over: drop the attribute (no lingering transitions) and
    // re-measure what was read while the content sat lower (the page's scroll range, ScrollTrigger's
    // ranges and ?debug markers, the scroll spy). Section positions themselves come from layout.
    window.setTimeout(() => {
      delete root.dataset.intro;
      ScrollTrigger.refresh();
      refreshScrollStore();
    }, 900);
  };

  const tl = gsap.timeline({ paused: true, onComplete: finish });
  // Flicker: on, off, on, off… each flash dimly reveals the client thinking, hand on the chin.
  tl.to(lit, { opacity: 0.9, duration: 0.05 }, 0.35)
    .to(dark, { opacity: 0.55, duration: 0.05 }, 0.35)
    .to(lit, { opacity: 0, duration: 0.05 }, 0.45)
    .to(dark, { opacity: 0.9, duration: 0.08 }, 0.45)
    .to(lit, { opacity: 0.6, duration: 0.04 }, 0.62)
    .to(dark, { opacity: 0.62, duration: 0.04 }, 0.62)
    .to(lit, { opacity: 0.1, duration: 0.06 }, 0.72)
    .to(dark, { opacity: 0.85, duration: 0.08 }, 0.72)
    // …then lights up gradually and the glow blooms outward.
    .to(lit, { opacity: 1, duration: 0.6, ease: 'power2.in' }, 0.9)
    .to(dark, { opacity: 0.45, duration: 0.5, ease: 'power2.out' }, 0.95)
    .to(glow, { opacity: 1, duration: 0.7, ease: 'power2.out' }, 1.1)
    .to(halo, { opacity: 1, scale: 1, duration: 1.2, ease: 'power2.out' }, 1.15);
  // A small "aha": the chin hand lifts a few centimetres, index finger slightly raised, then settles
  // onto the desk (its final pose IS the scrubbed timeline's start: skipping lands exactly on it).
  if (hand) {
    tl.set(hand, { from: 'chin', to: 'aha', t: 0, lift: 0 }, 1.15);
    tl.to(hand, { t: 1, duration: 0.55, ease: 'sine.inOut' }, 1.15);
    tl.set(hand, { from: 'aha', to: 'desk', t: 0, lift: 8 }, 2.0);
    tl.to(hand, { t: 1, duration: 0.7, ease: 'sine.inOut' }, 2.0);
  }
  handTo(tl, CLIENT_RIG, 'N', 'point', 1.3);
  signPowerOn(tl, SIGN, 2.45, 0.6);
  handTo(tl, CLIENT_RIG, 'N', 'rest', 2.25);
  tl
    // Camera zooms out: the bulb floats above the client's head.
    .to(dark, { opacity: 0, duration: 1, ease: 'power2.out' }, 1.35)
    .to(zoom, { scale: 1, duration: 1.6, ease: 'power3.inOut', onUpdate: syncZoom }, 1.35)
    // Content fades/slides in as the zoom finishes (CSS transition on [data-intro-hide]).
    .call(() => void (root.dataset.intro = 'done'), [], 2.55)
    .to({}, { duration: 0.45 }, 2.55);

  const onWheel = () => skip();
  const onKey = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key)) skip();
  };
  const removeListeners = () => {
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchmove', onWheel);
    window.removeEventListener('keydown', onKey);
  };

  function skip() {
    tl.progress(1);
    finish();
  }

  return {
    start() {
      getLenis()?.stop();
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('touchmove', onWheel, { passive: true });
      window.addEventListener('keydown', onKey);
      tl.play(0);
    },
    skip,
    kill() {
      removeListeners();
      tl.kill();
      if (!finished) {
        finished = true;
        groundZoom(1);
        delete root.dataset.intro;
        getLenis()?.start();
        signalIntroDone();
      }
    },
  };
}

/** Resolves once the boot loader (#boot in index.html) has been removed. */
export function afterBoot(cb: () => void): () => void {
  if (!document.getElementById('boot')) {
    const id = requestAnimationFrame(cb);
    return () => cancelAnimationFrame(id);
  }
  const mo = new MutationObserver(() => {
    if (!document.getElementById('boot')) {
      mo.disconnect();
      cb();
    }
  });
  mo.observe(document.body, { childList: true });
  return () => mo.disconnect();
}
