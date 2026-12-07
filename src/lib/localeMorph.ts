import { holdTextMirror } from '../story/layout';
import { prefersReducedMotion } from './motion';

/*
 * The language switch as a transition (user request 2026-12-07). Instead of snapping into the other
 * language and direction:
 *  - every piece on screen (panels, headings, the header's brand / links / buttons) glides from where
 *    it was to its place in the other language (FLIP: measured before and after the switch);
 *  - its words glitch while they travel (scrambled glyphs, Latin / Arabic / wire symbols) and lock
 *    into the new language from the reading start as they land;
 *  - the story scene behind slides out sideways and its mirrored side slides in from the other
 *    edge; its counter-flipped signs switch while it is off screen, so they never read backwards.
 * Over MORPH_MS (the build-in speed). Reduced motion: a short cross-fade. The text scramble only
 * writes the text nodes' values and puts the real text back at the end (React's own text is never
 * replaced); pieces keep their final height while their text scrambles, so nothing else reflows.
 */
export const MORPH_MS = 1600;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const PIECES = '.panel, [data-bi-unit], header a, header button, [data-morph]';
const MAX_TEXT = 300;
const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@$<>/|=+*~ابتثجحخدذرزسشصضطظعغفقكلمنهوي';

let finishCurrent: (() => void) | null = null;

const onScreen = (r: DOMRect) => r.bottom > -200 && r.top < window.innerHeight + 200 && r.width > 0;

/** Pieces on screen, outermost only (a piece inside another moves with it). */
function pieces(): HTMLElement[] {
  const all = [...document.querySelectorAll<HTMLElement>(PIECES)].filter((el) =>
    onScreen(el.getBoundingClientRect()),
  );
  const set = new Set(all);
  return all.filter((el) => {
    for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false;
    return true;
  });
}

/** Text nodes worth scrambling inside the pieces (visible, non-blank). */
function textNodes(roots: HTMLElement[]): Text[] {
  const out: Text[] = [];
  for (const root of roots) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n && out.length < MAX_TEXT; n = walk.nextNode()) {
      const t = n as Text;
      const parent = t.parentElement;
      if (!t.nodeValue?.trim() || !parent || parent.closest('svg, script, style, [aria-hidden="true"]'))
        continue;
      out.push(t);
    }
  }
  return out;
}

const rand = (s: string) => s[Math.floor(Math.random() * s.length)] as string;

/** The faces a language needs (Arabic loads only once it is used): loaded before the switch commits. */
const FONTS: Record<'ar' | 'en', string[]> = {
  ar: ['400 1em "IBM Plex Sans Arabic"', '600 1em "IBM Plex Sans Arabic"', '500 1em "Alexandria Variable"'],
  en: ['400 1em "Space Grotesk Variable"', '600 1em "Space Grotesk Variable"'],
};
const SAMPLE: Record<'ar' | 'en', string> = { ar: 'عربي', en: 'Latin' };

/** Starts loading a language's faces (the language buttons call it on hover / focus). */
export function preloadLocaleFonts(locale: 'ar' | 'en'): Promise<unknown> {
  if (!('fonts' in document)) return Promise.resolve();
  return Promise.all(FONTS[locale].map((f) => document.fonts.load(f, SAMPLE[locale]).catch(() => null)));
}

/**
 * Each piece's identity across the switch: its section and its place among that section's pieces
 * (React may rebuild an element whose key is language text, e.g. the education cards).
 */
function keyed(): Map<string, HTMLElement> {
  const count = new Map<string, number>();
  const out = new Map<string, HTMLElement>();
  for (const el of document.querySelectorAll<HTMLElement>(PIECES)) {
    const section =
      el.closest('section, header, footer')?.id || el.closest('header, footer')?.tagName || 'page';
    const n = count.get(section) ?? 0;
    count.set(section, n + 1);
    out.set(`${section}|${n}`, el);
  }
  return out;
}

/**
 * Runs the switch: `commit` must apply the new language synchronously (flushSync), including
 * <html lang dir> (a layout effect), so the new layout can be measured in the same frame.
 */
export async function morphLocale(commit: () => void, fromRtl: boolean): Promise<void> {
  finishCurrent?.();
  // The other language's faces first (normally preloaded on hover: no wait), so the measured layout
  // is the final one and nothing shifts when they arrive. Never more than 400ms.
  await Promise.race([
    preloadLocaleFonts(fromRtl ? 'en' : 'ar'),
    new Promise((r) => window.setTimeout(r, 400)),
  ]);
  if (prefersReducedMotion()) {
    commit();
    document.body.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return;
  }

  // ---- First: where everything is now. The story's signs keep reading the old way for now.
  // Marked while it runs (checks and screenshots wait for it to clear).
  document.documentElement.dataset.morphing = 'on';
  const shown = new Set(pieces());
  const first = new Map<string, DOMRect>();
  for (const [key, el] of keyed()) if (shown.has(el)) first.set(key, el.getBoundingClientRect());
  holdTextMirror(fromRtl);

  commit();

  // The same pieces after the switch (by identity, not element: some are rebuilt).
  const after = keyed();
  const els: HTMLElement[] = [];
  const firstOf = new Map<HTMLElement, DOMRect>();
  for (const [key, rect] of first) {
    const el = after.get(key);
    if (el) {
      els.push(el);
      firstOf.set(el, rect);
    }
  }

  // ---- Last: where everything is in the other language. Invert, then play.
  const anims: Animation[] = [];
  const locked: { el: HTMLElement; height: string }[] = [];
  for (const el of els) {
    const a = firstOf.get(el) as DOMRect;
    const b = el.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    // Hold the final height while the words scramble (no reflow outside the piece).
    locked.push({ el, height: el.style.height });
    el.style.height = `${b.height}px`;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    anims.push(
      el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], {
        duration: MORPH_MS,
        easing: EASE,
      }),
    );
  }

  // ---- The scene slides across (user request 2026-12-07): the old scene leaves the way the new
  // language reads from (English → Arabic: out to the left; back: out to the right), and the
  // mirrored one comes in from the other side. The stage is already mirrored by the commit, so the
  // first half shows it mirrored back (scaleX(-1) about the viewport centre = the old scene); the
  // flip and the signs' reading direction switch at the midpoint, while it is off screen.
  const stage = document.getElementById('story-stage');
  const out = fromRtl ? 100 : -100;
  const swing = stage?.animate(
    [
      { transform: 'translateX(0) scaleX(-1)', easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)' },
      { transform: `translateX(${out}%) scaleX(-1)`, offset: 0.5 },
      {
        transform: `translateX(${-out}%) scaleX(1)`,
        offset: 0.5,
        easing: 'cubic-bezier(0.25, 0.8, 0.45, 1)',
      },
      { transform: 'translateX(0) scaleX(1)' },
    ],
    { duration: MORPH_MS },
  );
  const midway = window.setTimeout(() => holdTextMirror(null), MORPH_MS / 2);

  // ---- The words glitch on their way and lock into the new language as they land.
  const texts = textNodes(els).map((node) => ({
    node,
    final: node.nodeValue as string,
    delay: Math.random() * 0.25,
  }));
  const t0 = performance.now();
  let raf = 0;
  let frame = 0;
  const scramble = () => {
    const t = Math.min(1, (performance.now() - t0) / MORPH_MS);
    // ~15 changes a second: a glitch, not a blur.
    if (frame++ % 4 === 0 || t >= 1) {
      for (const x of texts) {
        const p = Math.min(1, Math.max(0, (t - x.delay) / 0.7));
        const keep = Math.floor(x.final.length * p * p * (3 - 2 * p));
        let s = x.final.slice(0, keep);
        for (let i = keep; i < x.final.length; i++) {
          const c = x.final[i] as string;
          s += c === ' ' || c === '\n' ? c : rand(GLYPHS);
        }
        if (x.node.nodeValue !== s) x.node.nodeValue = s;
      }
    }
    if (t < 1) raf = requestAnimationFrame(scramble);
    else done();
  };

  let finished = false;
  function done() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(midway);
    for (const x of texts) if (x.node.nodeValue !== x.final) x.node.nodeValue = x.final;
    for (const a of anims) a.cancel();
    swing?.cancel();
    for (const l of locked) l.el.style.height = l.height;
    holdTextMirror(null);
    delete document.documentElement.dataset.morphing;
    finishCurrent = null;
  }
  finishCurrent = done;
  raf = requestAnimationFrame(scramble);
}
