import { useEffect, useRef } from 'react';
import { gsap } from '../../lib/gsap';
import { prefersReducedMotion } from '../../lib/motion';
import { currentScroll } from '../../lib/smoothScroll';
import { getTier, subscribeTier } from '../../lib/quality';
import { Ink, isEmptyAt, renderAllInk } from './ink';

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
 *  - MOVING: the pointer leaves a faint glowing trail (35% at most; each point 0.25s, then a 0.2s fade);
 *  - DRAWING: press and drag on EMPTY space (not a control, not text) to draw (each point 1.5s, then
 *    a 0.5s fade); the trail is off while any drawing is visible.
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
    // Offscreen layer for the moving trail (composited once at its opacity).
    const layerCanvas = document.createElement('canvas');
    const layer = layerCanvas.getContext('2d');
    if (!ctx || !layer) return;

    const html = document.documentElement;
    const ink = new Ink();
    const color = inkColor;
    let pos: { x: number; y: number } | null = null;
    let hovering = false;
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
      layerCanvas.width = vw * dpr;
      layerCanvas.height = vh * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layer.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    };

    const draw = () => {
      const now = performance.now();
      const alive = ink.prune(now);
      ctx.clearRect(0, 0, vw, vh);
      if (!disabled) {
        if (alive) renderAllInk(ctx, layer, ink.strokes, now, 0, currentScroll(), vw, vh);
        if (pos) drawNode(pos);
      }
      // Stop when idle: nothing alive and nothing changed since the last frame.
      if (!alive && !dirty) stop();
      dirty = false;
    };

    const drawNode = (p: { x: number; y: number }) => {
      if (hovering) {
        ctx.strokeStyle = `rgb(${nodeRgb()})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pressed ? 20 : 28, 0, Math.PI * 2);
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
      const p = page(e.clientX, e.clientY);
      const now = performance.now();
      if (ink.isDrawing()) ink.addDraw(p.x, p.y, now);
      else ink.addTrail(p.x, p.y, now, color());
      wake();
    };

    const endDrawing = () => {
      ink.endDraw();
      delete html.dataset.inking;
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return disable();
      // A press on the page scrollbar (outside the layout viewport) drags the scrollbar: no ink.
      if (e.clientX >= document.documentElement.clientWidth) return;
      onMove(e);
      pressed = true;
      if (e.button === 0 && e.isPrimary && isEmptyAt(e.target, e.clientX, e.clientY)) {
        // Drawing: no text selection, no native drag. (Clicks and the empty-click ping still fire.)
        e.preventDefault();
        html.dataset.inking = '';
        ink.endTrail();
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
      ink.endTrail();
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
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-cursor size-full"
    />
  );
}
