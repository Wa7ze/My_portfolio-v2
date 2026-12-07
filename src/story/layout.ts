import { FOCAL, FOCAL_CX, FOCAL_CY, H, W } from './world';

/*
 * Story framing (STORY.md "Layout"). A LAYOUT transform on #story-frame, recomputed on resize and
 * locale change; the scrubbed timeline never touches it, so it cannot break scrub determinism.
 *
 *   frame = translate(target) · scale(k·m, k) · translate(−FOCAL_CX, −FOCAL_CY)
 *
 * - target: the viewBox point under the centre of the story's focal area (right of the content
 *   column; left in RTL; the whole width below 1024px), vertically centred below the header.
 * - k ≤ 1 so the focal box always fits that area. m = −1 mirrors the story in RTL.
 * Mirrors --story-split in theme.css.
 */
export const STORY_SPLIT = 0.58;
export const STORY_GAP = 0.02;
export const DESKTOP_MIN = 1024;
const MARGIN = 20; // screen px kept free around the focal box
/** Fixed nav height (--nav-height): 64px, 72px from 1024px (pass 7: bigger title). */
const HEADER = 64;
const HEADER_DESKTOP = 72;

export interface FrameInfo {
  transform: string;
  k: number;
  rtl: boolean;
  /** The focal area in screen px (for debug / checks). */
  area: { x0: number; x1: number; y0: number; y1: number };
  /** LOCAL x range visible on screen (identical in RTL: the mirror is symmetric). */
  visible: { min: number; max: number };
  /** Screen px per local unit. */
  pxPerUnit: number;
}

export function computeFrame(w: number, h: number, rtl: boolean): FrameInfo {
  const s = Math.max(w / W, h / H); // xMidYMid slice
  const vx0 = W / 2 - w / s / 2;
  const vy0 = H / 2 - h / s / 2;
  const desktop = w >= DESKTOP_MIN;
  const split = w * (STORY_SPLIT + STORY_GAP);
  const x0 = desktop ? (rtl ? 0 : split) : 0;
  const x1 = desktop ? (rtl ? w - split : w) : w;
  const y0 = desktop ? HEADER_DESKTOP : HEADER;
  const y1 = h;
  const k = Math.min(1, (x1 - x0 - 2 * MARGIN) / s / FOCAL.w, (y1 - y0 - 2 * MARGIN) / s / FOCAL.h);
  const tx = vx0 + (x0 + x1) / 2 / s;
  const ty = vy0 + (y0 + y1) / 2 / s;
  const m = rtl ? -1 : 1;
  const f = (n: number) => n.toFixed(3);
  // Inverse of the frame for screen x = 0 and x = w (LTR; the RTL mirror gives the same range).
  const toLocal = (sx: number) =>
    FOCAL_CX + (sx / s + vx0 - (vx0 + (desktop ? (split + w) / 2 : w / 2) / s)) / k;
  return {
    visible: { min: toLocal(0), max: toLocal(w) },
    pxPerUnit: s * k,
    transform: `translate(${f(tx)} ${f(ty)}) scale(${f(k * m)} ${f(k)}) translate(${-FOCAL_CX} ${-FOCAL_CY})`,
    k,
    rtl,
    area: { x0, x1, y0, y1 },
  };
}

let current: FrameInfo | null = null;
export const currentFrame = () => current;

/** Called after the frame changes (the camera re-applies its band offsets in px). */
let frameListener: (() => void) | null = null;
export function setFrameListener(fn: (() => void) | null) {
  frameListener = fn;
}

/** Edge margin for everything that travels (STORY.md: about 4% of the viewport width). */
export const SAFE_MARGIN = 0.04;

/**
 * The LOCAL x range travelling elements may use: the visible range inset by 4% of the viewport
 * width plus `pad` local units (e.g. half the head's width) on both sides.
 */
export function safeRange(
  pad = 0,
  w = window.innerWidth,
  h = window.innerHeight,
): { min: number; max: number } {
  const f = computeFrame(w, h, false);
  const inset = (SAFE_MARGIN * w) / f.pxPerUnit + pad;
  return { min: f.visible.min + inset, max: f.visible.max - inset };
}

/** While the language switch slides the scene across, its text keeps the old reading direction. */
let textRtlHold: boolean | null = null;

/** Real text must never read mirrored: counter-flip it around its own centre. */
function applyUnmirror(rtl: boolean) {
  const flip = textRtlHold ?? rtl;
  document.querySelectorAll<SVGGElement>('[data-unmirror]').forEach((el) => {
    const cx = Number(el.dataset.unmirror);
    el.setAttribute('transform', flip ? `matrix(-1 0 0 1 ${2 * cx} 0)` : '');
  });
}

/**
 * Holds the story's text in the old reading direction (lib/localeMorph.ts: until the sliding scene is
 * off screen), or releases it (null) to follow the page again.
 */
export function holdTextMirror(rtl: boolean | null): void {
  textRtlHold = rtl;
  applyUnmirror(document.documentElement.dir === 'rtl');
}

/** Applies the frame now and on every resize / `dir` change. Returns a cleanup function. */
export function attachFrame(): () => void {
  const apply = () => {
    // Every band repeats the frame (StoryStage: #story-frame is the main band's).
    const frames = document.querySelectorAll('[data-story-frame]');
    if (!frames.length) return;
    const rtl = document.documentElement.dir === 'rtl';
    const next = computeFrame(window.innerWidth, window.innerHeight, rtl);
    const changed = next.transform !== current?.transform;
    current = next;
    if (changed) frames.forEach((f) => f.setAttribute('transform', next.transform));
    applyUnmirror(rtl);
    frameListener?.();
  };
  apply();
  window.addEventListener('resize', apply);
  const mo = new MutationObserver(apply);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] });
  return () => {
    window.removeEventListener('resize', apply);
    mo.disconnect();
  };
}
