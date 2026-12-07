import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import antennaAvif from '../../assets/pak/tv-antenna@2x.avif';
import antennaWebp from '../../assets/pak/tv-antenna@2x.webp';
import { wire } from '../../content/strings';
import { getLenis } from '../../lib/smoothScroll';
import { prefersReducedMotion } from '../../lib/motion';
import { raiseTopLayers } from '../../lib/topLayer';
import tv from '../../pak3d/tv.json';
import { useLocale } from '../../state/locale';
import { Img } from './Img';

export interface LightboxImage {
  src: string;
  /** AVIF twin, served first when the browser supports it. */
  avif?: string | undefined;
  alt: string;
}

type Open = (images: LightboxImage[], index?: number) => void;
const LightboxContext = createContext<Open | null>(null);

/*
 * Pak TV (user requests 2026-12-06): every full-size image (certificates, the CV preview, project
 * galleries) is shown ON Pak's face. His head flies out of the story toward the viewer from wherever
 * it is and grows to most of the view's height in his true proportions: a slim face that is all
 * screen, rimmed by a thin white-hot LED edge (no bezel), his antenna on top and his three LED bytes
 * on the edge. The screen powers on like a CRT. Power (top-right corner) turns him off: the picture
 * collapses to a dot and the head flies back to its place. The skip buttons sit on his side edges.
 * The previous / next pictures float just outside his face on either side (pointer devices; on
 * phones the screen clips them); hovering one pulls the reel toward it, clicking it goes there.
 * Pictures zoom to fill the screen when their shape is close to it. Every change slides; every button
 * press sinks in. Native <dialog>: Esc = power, ←/→ = skip, focus returns to the opener, background
 * scroll is paused.
 */

const F = tv.frame;
/** The head (head units): Pak's footprint (data-pak-shell), corner radius of his squircle. */
const HEAD = { w: 110, h: 86, r: 24 };
/** The screen sits this far inside the LED edge (head units). */
const INSET = 1.4;
/** The antenna tip above the head's top edge (head units). */
const ANTENNA_UP = 24;
/** Buttons (head units from the head's top left): power on the top-right corner, skips on the sides. */
const C45 = HEAD.r * (1 - Math.SQRT1_2);
const BTN = {
  power: { x: HEAD.w - C45, y: C45, r: 5.5 },
  prev: { x: 0, y: HEAD.h / 2, r: 5.5 },
  next: { x: HEAD.w, y: HEAD.h / 2, r: 5.5 },
};
const FLY_MS = 850;
const SLIDE_MS = 450;

/**
 * The open head (user decision): its LED edge runs round nearly the whole view (~3.7% in from the
 * sides, ~5.7% from the top, room for the caption below; the antenna may run off the top). k (px per
 * head unit) is set by the height, as if the box were Pak's head; it sizes the edge, the corners, the
 * buttons and each picture (Pak's face shape, centred). Phones: Pak's own shape across the width.
 */
function layout(): { k: number; top: number; w: number; h: number; pk: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw < 640) {
    const w = vw * 0.9;
    const k = w / HEAD.w;
    return { k, top: Math.max(ANTENNA_UP * k + 12, (vh - HEAD.h * k) / 2 - 16), w, h: HEAD.h * k, pk: k };
  }
  const top = vh * 0.057;
  const h = vh - top - Math.max(44, vh * 0.035);
  // A picture keeps the size it had on the slim head (Pak's face shape, ~72% of the height).
  const pk = Math.min((vh - 96) / (HEAD.h + ANTENNA_UP), (vw * 0.94) / (HEAD.w + 12));
  return { k: h / HEAD.h, top, w: vw * 0.926, h, pk };
}

/** The story head's box on screen (null when it is hidden or off screen). */
function storyHead(): { x: number; y: number; w: number; h: number; tilt: number } | null {
  const shell = document.querySelector('#pak-tilt > [data-pak-shell]');
  if (!shell) return null;
  const r = shell.getBoundingClientRect();
  if (!r.width || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth)
    return null;
  const root = document.getElementById('pak');
  const m = root ? getComputedStyle(root).transform : 'none';
  let tilt = 0;
  if (m && m !== 'none') {
    const v = new DOMMatrix(m);
    tilt = (Math.atan2(v.b, v.a) * 180) / Math.PI;
  }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, tilt };
}

/** Briefly shows a button pressed in (keyboard and peek clicks press the real button too). */
function press(el: HTMLElement | null) {
  if (!el) return;
  el.dataset.pressed = '';
  window.setTimeout(() => delete el.dataset.pressed, 160);
}

export function LightboxProvider({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const btn = {
    power: useRef<HTMLButtonElement>(null),
    prev: useRef<HTMLButtonElement>(null),
    next: useRef<HTMLButtonElement>(null),
  };
  const [images, setImages] = useState<LightboxImage[]>([]);
  const [index, setIndex] = useState(0);
  const [{ k, top, w: bw, h: bh, pk }, setLayout] = useState({ k: 8, top: 120, w: 1200, h: 700, pk: 8 });
  const [state, setState] = useState<'off' | 'opening' | 'on' | 'closing'>('off');
  const [pull, setPull] = useState<-1 | 0 | 1>(0);
  const from = useRef<ReturnType<typeof storyHead>>(null);
  /** Zoom of the current picture: scale and offset (px, transform-origin top left of its slide). */
  const zoom = useRef({ s: 1, x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);
  /** The current picture's box and the reduced-motion flag, for the zoom handlers. */
  const box = useRef({ pw: 1, ph: 1, reduced: false });
  const { dir } = useLocale();
  const rtl = dir === 'rtl';

  const open = useCallback<Open>((imgs, i = 0) => {
    setImages(imgs);
    setIndex(i);
    setPull(0);
    zoom.current = { s: 1, x: 0, y: 0 };
    setZoomed(false);
    setLayout(layout());
    from.current = storyHead();
    getLenis()?.stop();
    dialogRef.current?.showModal();
    // The modal joins the browser's top layer; put the cursor and its pings back above it.
    raiseTopLayers();
    setState('opening');
  }, []);

  /* ---------------------------------------------------------------- fly in / out */

  /** The transform that puts the open head onto the story head (or low in the view, small). */
  const homeTransform = useCallback(() => {
    const head = headRef.current;
    if (!head) return 'none';
    const r = head.getBoundingClientRect();
    // The open head's centre on screen (the transform origin is the head centre).
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const f = from.current;
    if (!f) return `translate(0px, ${window.innerHeight * 0.45}px) scale(0.12)`;
    // From Pak's own shape in the story to the box: width and height scale apart.
    return `translate(${f.x - cx}px, ${f.y - cy}px) rotate(${f.tilt}deg) scale(${f.w / bw}, ${f.h / bh})`;
  }, [bw, bh]);

  useLayoutEffect(() => {
    const head = headRef.current;
    const screen = screenRef.current;
    if (state !== 'opening' || !head || !screen) return;
    const story = document.getElementById('pak');
    if (prefersReducedMotion()) {
      head.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      setState('on');
      return;
    }
    if (story) story.style.visibility = 'hidden';
    screen.style.opacity = '0';
    const fly = head.animate(
      [
        { transform: `perspective(1400px) ${homeTransform()} rotateX(10deg)`, filter: 'brightness(1.15)' },
        { transform: 'perspective(1400px) translateZ(0) rotateX(0deg)', filter: 'brightness(1)' },
      ],
      { duration: FLY_MS, easing: 'cubic-bezier(0.45, 0.05, 0.2, 1)' },
    );
    fly.onfinish = () => {
      screen.style.opacity = '';
      // CRT power on: a bright line opens to the full screen.
      screen.animate(
        [
          { transform: 'scaleY(0.02) scaleX(0.6)', filter: 'brightness(3)' },
          { transform: 'scaleY(0.02) scaleX(1)', filter: 'brightness(3)', offset: 0.35 },
          { transform: 'scaleY(1) scaleX(1)', filter: 'brightness(1)' },
        ],
        { duration: 240, easing: 'ease-out' },
      );
      setState('on');
    };
  }, [state, homeTransform]);

  const turnOff = useCallback(() => {
    const dialog = dialogRef.current;
    const head = headRef.current;
    const screen = screenRef.current;
    if (!dialog || state === 'closing' || state === 'off') return;
    const finish = () => {
      const story = document.getElementById('pak');
      if (story) story.style.visibility = '';
      setState('off');
      dialog.close();
    };
    if (prefersReducedMotion() || !head || !screen) {
      if (head) head.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).onfinish = finish;
      else finish();
      return;
    }
    setState('closing');
    // CRT power off: the picture collapses to a bright line, then a dot; then the head flies home.
    const off = screen.animate(
      [
        { transform: 'scale(1, 1)', filter: 'brightness(1)' },
        { transform: 'scale(1, 0.02)', filter: 'brightness(3)', offset: 0.55 },
        { transform: 'scale(0, 0.02)', filter: 'brightness(3)' },
      ],
      { duration: 220, easing: 'ease-in', fill: 'forwards' },
    );
    off.onfinish = () => {
      const fly = head.animate(
        [
          { transform: 'perspective(1400px) translateZ(0) rotateX(0deg)' },
          { transform: `perspective(1400px) ${homeTransform()} rotateX(10deg)` },
        ],
        { duration: FLY_MS - 100, easing: 'cubic-bezier(0.6, 0, 0.4, 1)', fill: 'forwards' },
      );
      fly.onfinish = () => {
        finish();
        off.cancel();
        fly.cancel();
      };
    };
  }, [state, homeTransform]);

  // Once he is on, focus sits on the power button (keyboard users land on the head's controls).
  useEffect(() => {
    if (state === 'on' && !dialogRef.current?.contains(document.activeElement as Node | null))
      btn.power.current?.focus();
    if (state === 'on' && document.activeElement === dialogRef.current) btn.power.current?.focus();
  }, [state, btn.power]);

  /* ---------------------------------------------------------------- the dialog */

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      getLenis()?.start();
      const story = document.getElementById('pak');
      if (story) story.style.visibility = '';
      setState('off');
    };
    // Esc presses the power button (and plays the turn-off) instead of closing at once.
    const onCancel = (e: Event) => {
      e.preventDefault();
      press(btn.power.current);
      turnOff();
    };
    // A click on the backdrop (outside the head) turns him off too.
    const onClick = (e: MouseEvent) => e.target === dialog && turnOff();
    dialog.addEventListener('close', onClose);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('click', onClick);
    return () => {
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('click', onClick);
    };
  }, [turnOff, btn.power]);

  useEffect(() => {
    if (state === 'off') return;
    const onResize = () => setLayout(layout());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [state]);

  /* ---------------------------------------------------------------- stepping */

  const step = useCallback(
    (delta: -1 | 1) => {
      press(delta < 0 !== rtl ? btn.prev.current : btn.next.current);
      setIndex((i) => {
        const j = i + delta;
        if (j < 0 || j >= images.length) {
          // The end of the reel: a small bump against the edge, and back.
          const t = trackRef.current;
          const d = (delta > 0 ? -12 : 12) * (rtl ? -1 : 1);
          t?.animate([{ translate: '0 0' }, { translate: `${d}px 0` }, { translate: '0 0' }], {
            duration: 260,
            easing: 'ease-out',
          });
          return i;
        }
        return j;
      });
    },
    [images.length, rtl, btn.prev, btn.next],
  );

  /* ---------------------------------------------------------------- zoom (user request 2026-12-07) */

  /** The current picture's zoom layer. */
  const zoomEl = useCallback(
    () => screenRef.current?.querySelector<HTMLElement>('.tv-slide[data-current] .tv-zoom') ?? null,
    [],
  );
  /** Writes the zoom (one transform, GPU only); `anim` eases it (not under reduced motion). */
  const applyZoom = useCallback(
    (anim: boolean) => {
      const el = zoomEl();
      const z = zoom.current;
      if (el) {
        el.classList.toggle('is-anim', anim && !box.current.reduced);
        el.style.transform = z.s === 1 ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
        el.dataset.cursorHint = z.s > 1 ? 'out' : 'in';
      }
      setZoomed(z.s > 1);
      // Zoomed, the screen belongs to the one picture: the peeks (and their pull) step aside.
      if (z.s > 1) setPull(0);
    },
    [zoomEl],
  );
  /** Keeps the zoomed picture covering its box (its edges never come inside). */
  const clampPan = () => {
    const z = zoom.current;
    const { pw, ph } = box.current;
    if (z.s <= 1.001) {
      zoom.current = { s: 1, x: 0, y: 0 };
      return;
    }
    z.x = Math.min(0, Math.max(pw - pw * z.s, z.x));
    z.y = Math.min(0, Math.max(ph - ph * z.s, z.y));
  };
  /** Zooms to scale `s` (1–6) around a point of the picture's box (px), keeping that point still. */
  const zoomTo = useCallback(
    (s: number, px: number, py: number, anim: boolean) => {
      const z = zoom.current;
      const ns = Math.min(6, Math.max(1, s));
      z.x = px - (px - z.x) * (ns / z.s);
      z.y = py - (py - z.y) * (ns / z.s);
      z.s = ns;
      clampPan();
      applyZoom(anim);
    },
    [applyZoom],
  );

  // A new picture always arrives fitted: the zoom resets whenever the picture changes.
  useEffect(() => {
    zoom.current = { s: 1, x: 0, y: 0 };
    setZoomed(false);
    for (const el of screenRef.current?.querySelectorAll<HTMLElement>('.tv-zoom') ?? []) {
      el.classList.toggle('is-anim', !box.current.reduced);
      el.style.transform = '';
      el.dataset.cursorHint = 'in';
    }
  }, [index]);

  // Click (tap) the picture: zoom in 2.5× there, or back to fit. Drag a zoomed picture to pan.
  // Ctrl / ⌘ + wheel (or a trackpad pinch) zooms round the pointer; a plain wheel pans when zoomed.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || state === 'off') return;
    let press: { x: number; y: number; zx: number; zy: number; moved: boolean; id: number } | null = null;
    /** A client point in the current picture's box (px), or its centre when outside it. */
    const local = (cx: number, cy: number) => {
      const slide = zoomEl()?.parentElement;
      const { pw, ph } = box.current;
      if (!slide) return { x: pw / 2, y: ph / 2, inside: false };
      const r = slide.getBoundingClientRect();
      const inside = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
      return inside ? { x: cx - r.left, y: cy - r.top, inside } : { x: pw / 2, y: ph / 2, inside };
    };
    const onDown = (e: PointerEvent) => {
      const el = zoomEl();
      if (!el || e.button !== 0 || !(e.target as Element | null)?.closest?.('.tv-slide[data-current]'))
        return;
      const z = zoom.current;
      press = { x: e.clientX, y: e.clientY, zx: z.x, zy: z.y, moved: false, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      if (!press.moved && Math.hypot(dx, dy) > 5) press.moved = true;
      if (press.moved && zoom.current.s > 1) {
        zoom.current.x = press.zx + dx;
        zoom.current.y = press.zy + dy;
        clampPan();
        const el = zoomEl();
        if (el) el.dataset.cursorHint = 'grab';
        applyZoom(false);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const { moved } = press;
      press = null;
      const el = zoomEl();
      if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (moved) {
        if (el) el.dataset.cursorHint = zoom.current.s > 1 ? 'out' : 'in';
        return;
      }
      const p = local(e.clientX, e.clientY);
      zoomTo(zoom.current.s > 1 ? 1 : 2.5, p.x, p.y, true);
    };
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      if (e.ctrlKey || e.metaKey) {
        // Never the browser's page zoom while Pak is on: the wheel zooms the picture.
        e.preventDefault();
        const p = local(e.clientX, e.clientY);
        zoomTo(zoom.current.s * Math.exp(-e.deltaY * unit * 0.0022), p.x, p.y, false);
      } else if (zoom.current.s > 1) {
        e.preventDefault();
        const z = zoom.current;
        if (e.shiftKey && !e.deltaX) z.x -= e.deltaY * unit;
        else {
          z.x -= e.deltaX * unit;
          z.y -= e.deltaY * unit;
        }
        clampPan();
        applyZoom(false);
      }
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointermove', onMove);
    dialog.addEventListener('pointerup', onUp);
    dialog.addEventListener('pointercancel', onUp);
    dialog.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointermove', onMove);
      dialog.removeEventListener('pointerup', onUp);
      dialog.removeEventListener('pointercancel', onUp);
      dialog.removeEventListener('wheel', onWheel);
    };
  }, [state, zoomEl, zoomTo, applyZoom]);

  // ←/→ press the matching skip button (screen sides: mirrored in RTL); + / − / 0 zoom.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || state === 'off') return;
    const onKey = (e: KeyboardEvent) => {
      const { pw, ph } = box.current;
      if (e.key === 'ArrowRight') step(rtl ? -1 : 1);
      else if (e.key === 'ArrowLeft') step(rtl ? 1 : -1);
      else if (e.key === '+' || e.key === '=') zoomTo(zoom.current.s * 1.5, pw / 2, ph / 2, true);
      else if (e.key === '-' || e.key === '_') zoomTo(zoom.current.s / 1.5, pw / 2, ph / 2, true);
      else if (e.key === '0') zoomTo(1, pw / 2, ph / 2, true);
    };
    dialog.addEventListener('keydown', onKey);
    return () => dialog.removeEventListener('keydown', onKey);
  }, [state, rtl, step, zoomTo]);

  /* ---------------------------------------------------------------- render */

  const current = images[index];
  const many = images.length > 1;
  /** The screen: the whole face inside the LED edge. */
  /** The screen (inside the LED edge) and one picture: Pak's face shape at the screen's height. */
  const sw = bw - 2 * INSET * k;
  const sh = bh - 2 * INSET * k;
  const pw = Math.min(sw, (HEAD.w - 2 * INSET) * pk);
  const ph = Math.min(sh, (HEAD.h - 2 * INSET) * pk);
  // Peeks need a pointer that hovers and room to show them; phones get one picture at a time.
  const [peeks, setPeeks] = useState(true);
  useEffect(() => {
    const q = window.matchMedia('(hover: hover) and (min-width: 640px)');
    const set = () => setPeeks(q.matches);
    set();
    q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);
  // Every picture is screen-sized; the neighbours float just outside the face (pointer devices).
  const gap = pw * (peeks ? 0.04 : 0.06);
  /** Where the current picture starts (centred); the neighbours show in the room either side. */
  const lead = peeks ? (sw - pw) / 2 : 0;
  const sign = rtl ? -1 : 1;
  // The screen is laid out left to right (dir="ltr"); in RTL the reel runs the other way.
  const offset = lead - sign * index * (pw + gap) - pull * 24;
  // Zoom to fill when a picture's shape is close to the screen's; otherwise show it whole.
  useEffect(() => {
    const screen = screenRef.current;
    if (!screen || state === 'off') return;
    const ratio = pw / ph;
    const fit = (img: HTMLImageElement) => {
      const r = img.naturalWidth / img.naturalHeight;
      if (r) img.dataset.fit = Math.max(r / ratio, ratio / r) <= 1.25 ? 'cover' : 'contain';
    };
    for (const img of screen.querySelectorAll<HTMLImageElement>('.tv-img'))
      if (img.complete) fit(img);
      else img.addEventListener('load', () => fit(img), { once: true });
  }, [state, index, images, pw, ph]);
  const reduced = typeof window !== 'undefined' && prefersReducedMotion();
  box.current = { pw, ph, reduced };

  const button = (which: keyof typeof BTN, label: string, onPress: () => void, icon: ReactNode) => {
    const b = BTN[which];
    return (
      <button
        key={which}
        ref={btn[which]}
        type="button"
        aria-label={label}
        onClick={onPress}
        className="tv-btn"
        style={{
          left: b.x > HEAD.w / 2 ? bw - (HEAD.w - b.x) * k : b.x * k,
          top: b.y === HEAD.h / 2 ? bh / 2 : b.y * k,
          width: 2 * b.r * k,
          height: 2 * b.r * k,
        }}
      >
        {icon}
      </button>
    );
  };
  // Screen sides: the left skip goes back (forward in RTL).
  const leftDelta = rtl ? 1 : -1;
  const rightDelta = rtl ? -1 : 1;
  const hasLeft = index + leftDelta >= 0 && index + leftDelta < images.length;
  const hasRight = index + rightDelta >= 0 && index + rightDelta < images.length;

  return (
    <LightboxContext.Provider value={open}>
      {children}
      <dialog ref={dialogRef} aria-label={current?.alt} className="tv-dialog" data-state={state}>
        {state !== 'off' && current && (
          <div className="tv-stage">
            <div
              ref={headRef}
              className="tv-head"
              style={{
                width: bw,
                height: bh,
                left: `calc(50% - ${bw / 2}px)`,
                top,
                borderRadius: HEAD.r * k,
                ['--k' as string]: `${k}px`,
              }}
            >
              {/* The antenna, on top of the head (from the 3D render). */}
              <picture className="contents">
                <source type="image/avif" srcSet={antennaAvif} />
                <img
                  src={antennaWebp}
                  alt=""
                  className="tv-antenna"
                  draggable={false}
                  style={{
                    left: bw / 2 + F.x0 * k,
                    top: -(-45 - F.y0) * k,
                    width: F.w * k,
                    height: F.h * k,
                  }}
                />
              </picture>

              {/* The screen: the whole face. A reel of every picture, the current one on the face. */}
              <div
                ref={screenRef}
                className="tv-screen"
                data-zoomed={zoomed ? '' : undefined}
                dir="ltr"
                style={{ inset: INSET * k, borderRadius: (HEAD.r - INSET) * k }}
              >
                <div
                  ref={trackRef}
                  className="tv-track"
                  style={{
                    transform: `translateX(${offset}px)`,
                    transitionDuration: reduced ? '0ms' : `${pull !== 0 ? 250 : SLIDE_MS}ms`,
                  }}
                >
                  {images.map((img, i) => (
                    <div
                      key={img.src}
                      className="tv-slide"
                      data-current={i === index ? '' : undefined}
                      data-lit={
                        (pull === 1 && i === index + rightDelta) || (pull === -1 && i === index + leftDelta)
                          ? ''
                          : undefined
                      }
                      aria-hidden={i !== index}
                      style={{
                        width: pw,
                        height: ph,
                        top: (sh - ph) / 2,
                        borderRadius: 6 * pk,
                        transform: `translateX(${sign * i * (pw + gap)}px)`,
                      }}
                    >
                      {Math.abs(i - index) <= 1 && (
                        <div
                          className="tv-zoom"
                          data-interactive={i === index ? '' : undefined}
                          data-cursor-hint={i === index ? 'in' : undefined}
                        >
                          <Img
                            src={img.src}
                            avif={img.avif}
                            alt={img.alt}
                            decoding="async"
                            className="tv-img"
                            draggable={false}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {/* The LED edge, drawn over the reel; the three LED bytes sit on it. */}
              <span className="tv-edge" aria-hidden="true" style={{ borderRadius: HEAD.r * k }} />
              <span className="tv-bytes" aria-hidden="true" style={{ top: 0, gap: 3 * k }}>
                {(['cyan', 'pink', 'lime'] as const).map((c) => (
                  <i key={c} data-c={c} style={{ width: 6.4 * k, height: 2.6 * k }} />
                ))}
              </span>
              {peeks && !zoomed && hasLeft && (
                <button
                  type="button"
                  className="tv-peek"
                  aria-label={rtl ? wire.a11y.nextImage : wire.a11y.prevImage}
                  onPointerEnter={() => setPull(-1)}
                  onPointerLeave={() => setPull(0)}
                  onClick={() => step(leftDelta as -1 | 1)}
                  style={{ left: INSET * k, width: lead }}
                />
              )}
              {peeks && !zoomed && hasRight && (
                <button
                  type="button"
                  className="tv-peek"
                  aria-label={rtl ? wire.a11y.prevImage : wire.a11y.nextImage}
                  onPointerEnter={() => setPull(1)}
                  onPointerLeave={() => setPull(0)}
                  onClick={() => step(rightDelta as -1 | 1)}
                  style={{ right: INSET * k, width: lead }}
                />
              )}

              {button(
                'power',
                wire.a11y.close,
                turnOff,
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3v8" />
                  <path d="M7.05 6.05a8 8 0 1 0 9.9 0" />
                </svg>,
              )}
              {many &&
                button(
                  'prev',
                  rtl ? wire.a11y.nextImage : wire.a11y.prevImage,
                  () => step(leftDelta as -1 | 1),
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 5v14" />
                    <path d="M18 5 9 12l9 7Z" className="fill" />
                  </svg>,
                )}
              {many &&
                button(
                  'next',
                  rtl ? wire.a11y.prevImage : wire.a11y.nextImage,
                  () => step(rightDelta as -1 | 1),
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18 5v14" />
                    <path d="M6 5l9 7-9 7Z" className="fill" />
                  </svg>,
                )}
            </div>
            <p className="tv-caption">
              {current.alt}
              {many && (
                <span dir="ltr" className="font-mono text-fg-3">
                  {index + 1}/{images.length}
                </span>
              )}
            </p>
          </div>
        )}
      </dialog>
    </LightboxContext.Provider>
  );
}

export function useLightbox(): Open {
  const ctx = useContext(LightboxContext);
  if (!ctx) throw new Error('useLightbox must be used inside LightboxProvider');
  return ctx;
}
