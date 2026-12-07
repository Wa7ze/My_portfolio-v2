import { onPakMood, type PakMood } from '../../lib/events';
import { gsap } from '../../lib/gsap';
import { getTier } from '../../lib/quality';
import { PAK, pakIds } from './PakHead';

/*
 * Pak's interactive moods (user decision 2026-12-05: the legacy moods return, layered on the story's
 * Pak). Time-based, never on the scrubbed master timeline: they only touch groups the timeline never
 * animates (`jolt`, `face`, `gaze`, the mood faces, `zzz`, the inner antenna group), so scrolling
 * backwards or forwards never fights a mood, and a mood never changes what a scroll position shows.
 *
 *   gaze      the LED eyes look toward the pointer (fine pointers, not on the LOW tier; eases home
 *             after 4 s of stillness)
 *   sleep     408 idle timeout: eyes close to "— —", z's float up, the antenna droops
 *   wake      connection re-established: startled (round eyes, a hop, the antenna wobbles)
 *   dizzy     429 rate limit: spiral eyes spin, the head wobbles
 *   wink      an external link opened
 *
 * Off under reduced motion (useStoryProgress never starts it).
 */
type Mood = 'none' | PakMood | 'startled';

const GAZE_IDLE_MS = 4000;
const GAZE_MEASURE_MS = 66;
const GAZE_REACH = { x: 5, y: 3.5 };
/** Share of the reach left while the glasses are on (≈ 1.5 units: the eyes stay inside the lenses). */
const GLASSES_REACH = 0.3;

export function startPakMoods(id: string): () => void {
  const ids = pakIds(id);
  const q = (sel: string) => document.querySelector<SVGGElement>(sel);
  const eyes = q(ids.eyes);
  const gaze = q(ids.gaze);
  const face = q(ids.face);
  const jolt = q(ids.jolt);
  const glasses = q(ids.glasses);
  if (!eyes || !gaze || !face || !jolt) return () => {};
  const antenna = ids.antennaMood;
  const rtl = () => document.documentElement.dir === 'rtl';

  gsap.set(jolt, { svgOrigin: PAK.origin.bottom });
  gsap.set(antenna, { svgOrigin: PAK.origin.antenna });
  document.querySelectorAll<SVGGElement>(`${ids.dizzy} [data-spin]`).forEach((g) => {
    gsap.set(g, { svgOrigin: `${PAK.eyeDx * Number(g.dataset.spin)} ${PAK.eyeY}` });
  });

  let mood: Mood = 'none';
  let tl: gsap.core.Timeline | null = null;
  let zLoop: gsap.core.Timeline | null = null;

  /* ---------------------------------------------------------------- gaze */

  const gx = gsap.quickTo(gaze, 'x', { duration: 0.45, ease: 'power3' });
  const gy = gsap.quickTo(gaze, 'y', { duration: 0.45, ease: 'power3' });
  const pointer = { x: 0, y: 0, t: -Infinity };
  let gazing = false;
  let measured = -Infinity;
  const aim = () => {
    const now = performance.now();
    if (mood !== 'none' || now - pointer.t > GAZE_IDLE_MS || getTier() === 'low') {
      gx(0);
      gy(0);
      gazing = false;
      gsap.ticker.remove(aim);
      return;
    }
    // Reading the eyes' box after the frame's writes forces a style + layout pass: ~15 Hz is plenty,
    // since the eyes ease toward each new aim over 0.45 s.
    if (now - measured < GAZE_MEASURE_MS) return;
    measured = now;
    // The eyes' own box: symmetric round the face centre, whatever the head is doing.
    const r = eyes.getBoundingClientRect();
    if (!r.width) return;
    const dx = Math.max(-1, Math.min(1, (pointer.x - (r.left + r.width / 2)) / 180));
    const dy = Math.max(-1, Math.min(1, (pointer.y - (r.top + r.height / 2)) / 180));
    // With the client's glasses on, the eyes stay centred behind the lenses (a small glance only).
    const k = glasses && Number(gsap.getProperty(glasses, 'opacity')) > 0.5 ? GLASSES_REACH : 1;
    // RTL mirrors the story frame (scale −1): a screen offset is the opposite local offset.
    gx(dx * GAZE_REACH.x * k * (rtl() ? -1 : 1));
    gy(dy * GAZE_REACH.y * k);
  };
  const fine = window.matchMedia('(pointer: fine)').matches;
  const onMove = (e: PointerEvent) => {
    if (!fine || e.pointerType !== 'mouse' || getTier() === 'low') return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.t = performance.now();
    if (!gazing && mood === 'none') {
      gazing = true;
      gsap.ticker.add(aim);
    }
  };

  /* ---------------------------------------------------------------- moods */

  const faces = [ids.sleep, ids.dizzy, ids.startled, ids.wink, ids.zzz];
  const clear = () => {
    tl?.kill();
    tl = null;
    zLoop?.kill();
    zLoop = null;
    gsap.set(faces, { opacity: 0 });
    gsap.set(face, { opacity: 1 });
    gsap.set(jolt, { x: 0, y: 0, rotation: 0 });
    gsap.set(antenna, { rotation: 0 });
    gsap.set(`${ids.dizzy} [data-spin]`, { rotation: 0 });
    mood = 'none';
  };
  /** Swaps the timeline's face for a mood face. */
  const swap = (t: gsap.core.Timeline, group: string) =>
    t.to(face, { opacity: 0, duration: 0.12 }, 0).to(group, { opacity: 1, duration: 0.12 }, 0);

  function sleep() {
    clear();
    mood = 'sleep';
    gx(0);
    gy(0);
    tl = gsap.timeline();
    swap(tl, ids.sleep);
    tl.to(antenna, { rotation: 18, duration: 0.9, ease: 'sine.inOut' }, 0)
      .to(jolt, { y: 3, rotation: -3, duration: 0.9, ease: 'sine.inOut' }, 0)
      .set(ids.zzz, { opacity: 1 }, 0.5);
    // The z's float up one after another (a slow idle loop).
    const zs = document.querySelectorAll(`${ids.zzz} [data-z]`);
    const loop = gsap.timeline({ repeat: -1, delay: 0.5 });
    zs.forEach((z, i) => {
      loop
        .fromTo(z, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.7, ease: 'sine.out' }, i * 0.5)
        .to(z, { opacity: 0, y: -8, duration: 0.7, ease: 'sine.in' }, i * 0.5 + 0.9);
    });
    zLoop = loop;
  }

  function wake() {
    if (mood !== 'sleep') return;
    clear();
    mood = 'startled';
    tl = gsap.timeline({ onComplete: clear });
    swap(tl, ids.startled);
    tl.to(jolt, { y: -12, duration: 0.14, ease: 'power2.out' }, 0)
      .to(jolt, { y: 0, duration: 0.32, ease: 'power2.in' }, 0.14)
      .fromTo(antenna, { rotation: -16 }, { rotation: 0, duration: 0.9, ease: 'elastic.out(1, 0.3)' }, 0.05)
      .to({}, { duration: 0.5 }, 0.46);
  }

  function dizzy() {
    if (mood === 'sleep') return;
    clear();
    mood = 'dizzy';
    tl = gsap.timeline({ onComplete: clear });
    swap(tl, ids.dizzy);
    tl.to(`${ids.dizzy} [data-spin]`, { rotation: 720, duration: 2, ease: 'power1.inOut' }, 0)
      .to(jolt, { rotation: 7, duration: 0.25, ease: 'sine.inOut', yoyo: true, repeat: 5 }, 0)
      .to(jolt, { rotation: 0, duration: 0.3, ease: 'sine.out' }, 1.5)
      .to(antenna, { rotation: -10, duration: 0.25, ease: 'sine.inOut', yoyo: true, repeat: 5 }, 0.05)
      .to({}, { duration: 0.3 }, 2);
  }

  function wink() {
    if (mood !== 'none') return;
    mood = 'wink';
    tl = gsap.timeline({ onComplete: clear });
    swap(tl, ids.wink);
    tl.to(jolt, { rotation: -5, duration: 0.16, ease: 'power2.out' }, 0)
      .to(jolt, { rotation: 0, duration: 0.45, ease: 'sine.out' }, 0.16)
      .to({}, { duration: 0.55 }, 0.6);
  }

  const offMood = onPakMood((m) => {
    if (m === 'sleep') sleep();
    else if (m === 'wake') wake();
    else if (m === 'dizzy') dizzy();
    else if (m === 'wink') wink();
  });
  window.addEventListener('pointermove', onMove, { passive: true });

  return () => {
    offMood();
    window.removeEventListener('pointermove', onMove);
    gsap.ticker.remove(aim);
    clear();
    gsap.set(gaze, { x: 0, y: 0 });
  };
}

/**
 * The packet header's LED bytes light up in sequence now and then (a quiet life sign). An idle loop
 * (run by lib/idleClock: slower on MEDIUM, paused on LOW).
 */
export function bytesFlow(id: string): gsap.core.Timeline {
  const bytes = document.querySelectorAll(`${pakIds(id).bytes} [data-byte]`);
  const flow = gsap.timeline({ repeat: -1, repeatDelay: 2.4 });
  bytes.forEach((b, i) => {
    flow.to(b, { opacity: 0.25, duration: 0.06, ease: 'none' }, i * 0.16);
    flow.to(b, { opacity: 1, duration: 0.12, ease: 'power1.out' }, i * 0.16 + 0.12);
  });
  return flow;
}
