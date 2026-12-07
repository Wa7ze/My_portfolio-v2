import { useEffect, useRef } from 'react';
import { topLayer } from '../../lib/topLayer';
import { gsap } from '../../lib/gsap';
import { prefersReducedMotion } from '../../lib/motion';
import { currentScroll } from '../../lib/smoothScroll';
import { getTier, subscribeTier } from '../../lib/quality';
import { Ink, isEmptyAt, renderInk } from './ink';

const INTERACTIVE = 'a, button, [role="button"], summary, label, [data-interactive]';
const isLight = () => document.documentElement.dataset.theme === 'light';

/** Ink colour (STORY.md "Neon city"): electric cyan; its deeper outline tint on the light theme. */
const inkCache: Partial<Record<'light' | 'dark', string>> = {};
function inkColor(): string {
  const mode = isLight() ? 'light' : 'dark';
  return (inkCache[mode] ??=
    getComputedStyle(document.documentElement)
      .getPropertyValue(mode === 'light' ? '--color-deep-cyan' : '--color-halo-cyan')
      .trim() || '#00f0ff');
}

/** The cursor node's colour as RGB channels (canvas strokes with alpha). */
const nodeRgb = () => (isLight() ? '0 101 122' : '0 240 255');

/**
 * Desktop-mouse-only cursor (legacy lib/widgets/custom_cursor.dart) + cursor ink, on ONE
 * screen-fixed canvas (pointer-events: none, never blocks a click):
 *  - a glowing cyan node that follows the pointer, and a ring over interactive elements (shrinks
 *    while pressed);
 *  - DRAWING: press and drag on EMPTY space (not a control, not text) to draw (each point 1.5s, then
 *    a 0.5s fade). Plain pointer moves leave no trail (user decision 2026-12-05).
 * Ink is stored in PAGE coordinates and drawn at (page − scroll) every frame, so drawings scroll
 * with the content. Rendering runs on gsap.ticker (after Lenis has moved the page, same frame) and
 * only while there is something to draw. Enabled after the first mouse move; disabled for the rest
 * of the session on the first touch/pen event; never enabled under reduced motion.
 */
export function CustomCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion() || !window.matchMedia('(pointer: fine)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Above everything, the image viewer's modal dialog included (lib/topLayer.ts).
    const offTop = topLayer(canvas);

    const html = document.documentElement;
    const ink = new Ink();
    const color = inkColor;
    let pos: { x: number; y: number } | null = null;
    let hovering = false;
    /** An element asking for a hint ring (Pak TV's picture: zoom in / out / grab). */
    let hintEl: HTMLElement | null = null;
    let pressed = false;
    let enabled = false;
    let disabled = false;
    let running = false;
    let dirty = false;
    let vw = window.innerWidth;
    let vh = window.innerHeight;

    const resize = () => {
      // LOW quality tier: the canvas at CSS resolution (STORY.md "Performance budget").
      const dpr = getTier() === 'low' ? 1 : Math.min(2, window.devicePixelRatio || 1);
      vw = window.innerWidth;
      vh = window.innerHeight;
      canvas.width = vw * dpr;
      canvas.height = vh * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    };

    const draw = () => {
      const now = performance.now();
      const alive = ink.prune(now);
      ctx.clearRect(0, 0, vw, vh);
      if (!disabled) {
        if (alive) renderInk(ctx, ink.strokes, now, 0, currentScroll(), vw, vh);
        if (pos) drawNode(pos);
      }
      // Stop when idle: nothing alive and nothing changed since the last frame.
      if (!alive && !dirty) stop();
      dirty = false;
    };

    const drawNode = (p: { x: number; y: number }) => {
      // The hint is read as it is drawn, so it flips the moment the picture zooms.
      const hint = hintEl?.isConnected ? hintEl.dataset.cursorHint : undefined;
      if (hovering || hint) {
        ctx.strokeStyle = `rgb(${nodeRgb()})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pressed || hint === 'grab' ? 20 : 28, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (hint === 'in' || hint === 'out') {
        // A small + / − on the ring's upper right: zoom in / out.
        const cx = p.x + 27;
        const cy = p.y - 27;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy);
        ctx.lineTo(cx + 6, cy);
        if (hint === 'in') {
          ctx.moveTo(cx, cy - 6);
          ctx.lineTo(cx, cy + 6);
        }
        ctx.stroke();
      }
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 12);
      glow.addColorStop(0, `rgb(${nodeRgb()} / 0.45)`);
      glow.addColorStop(1, `rgb(${nodeRgb()} / 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgb(${nodeRgb()})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    };

    function wake() {
      dirty = true;
      if (running) return;
      running = true;
      gsap.ticker.add(draw);
    }
    function stop() {
      if (!running) return;
      running = false;
      gsap.ticker.remove(draw);
    }

    const disable = () => {
      disabled = true;
      html.classList.remove('custom-cursor');
      endDrawing();
      wake();
    };

    const page = (x: number, y: number) => ({ x, y: y + currentScroll() });

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return disable();
      if (disabled) return;
      if (!enabled) {
        enabled = true;
        html.classList.add('custom-cursor');
      }
      pos = { x: e.clientX, y: e.clientY };
      hovering = !!(e.target as Element | null)?.closest(INTERACTIVE);
      hintEl = (e.target as Element | null)?.closest?.<HTMLElement>('[data-cursor-hint]') ?? null;
      if (ink.isDrawing()) {
        const p = page(e.clientX, e.clientY);
        ink.addDraw(p.x, p.y, performance.now());
      }
      wake();
    };

    const endDrawing = () => {
      ink.endDraw();
      delete html.dataset.inking;
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return disable();
      // A press on the page scrollbar (NeonScrollbar, or a native one) drags it: no ink.
      if ((e.target as Element | null)?.closest?.('[data-scrollbar]')) return;
      if (e.clientX >= document.documentElement.clientWidth) return;
      onMove(e);
      pressed = true;
      if (e.button === 0 && e.isPrimary && isEmptyAt(e.target, e.clientX, e.clientY)) {
        // Drawing: no text selection, no native drag. (Clicks and the empty-click ping still fire.)
        e.preventDefault();
        html.dataset.inking = '';
        const p = page(e.clientX, e.clientY);
        ink.beginDraw(p.x, p.y, performance.now(), color());
      }
      wake();
    };
    const onUp = () => {
      pressed = false;
      endDrawing();
      wake();
    };
    const onLeave = () => {
      pos = null;
      wake();
    };
    // Scrolling while a stroke is held keeps the line going: the pointer is fixed on screen, but
    // its PAGE position moves with the scroll.
    const onScroll = () => {
      if (!ink.isDrawing() || !pos) return;
      const p = page(pos.x, pos.y);
      ink.addDraw(p.x, p.y, performance.now());
      wake();
    };
    const blockSelect = (e: Event) => {
      if (ink.isDrawing()) e.preventDefault();
    };

    resize();
    window.addEventListener('resize', resize);
    const offTier = subscribeTier(resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('selectstart', blockSelect);
    document.addEventListener('dragstart', blockSelect);
    html.addEventListener('pointerleave', onLeave);
    return () => {
      stop();
      offTier();
      html.classList.remove('custom-cursor');
      delete html.dataset.inking;
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('selectstart', blockSelect);
      document.removeEventListener('dragstart', blockSelect);
      html.removeEventListener('pointerleave', onLeave);
      offTop();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-ink=""
      aria-hidden="true"
      popover="manual"
      className="pointer-events-none fixed inset-0 z-cursor top-layer size-full"
    />
  );
}
