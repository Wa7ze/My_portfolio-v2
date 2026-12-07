import { useEffect, useRef, useState } from 'react';
import { currentScroll, jumpToY, scrollToY } from '../../lib/smoothScroll';

/*
 * The page scrollbar, drawn by the page (user request 2026-12-07): the white-hot neon thumb on the
 * section's dark track, as the native bar looked, but the custom cursor now draws over it, and the
 * exact point under the pointer darkens (a soft dark pool). Dragging the thumb keeps the grabbed point
 * dark while the rest of it stays lit. Fine pointers only (global.css hides the native bar there);
 * touch keeps its native overlay bar. Scrolling goes through Lenis (jumpToY / scrollToY), so the story
 * follows exactly as it did with the native bar. Decorative for assistive tech: the page scrolls by
 * keyboard as before.
 */
const MIN_THUMB = 28;
const QUERY = '(hover: hover) and (pointer: fine)';

export function NeonScrollbar() {
  const [on, setOn] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = window.matchMedia(QUERY);
    const set = () => setOn(q.matches);
    set();
    q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);

  useEffect(() => {
    const bar = barRef.current;
    const thumb = thumbRef.current;
    const spot = spotRef.current;
    if (!on || !bar || !thumb || !spot) return;

    const geo = { h: 0, max: 0, len: 0, top: 0 };
    /** The spot: 'hover' follows the pointer, 'grab' stays on the held point of the thumb. */
    let mode: 'none' | 'hover' | 'grab' = 'none';
    let pointerY = 0;
    let grab = 0;
    let drag: { y: number; scroll: number } | null = null;
    let last = { top: -1, len: -1, spot: -1 };

    const measure = () => {
      geo.h = window.innerHeight;
      geo.max = Math.max(0, document.documentElement.scrollHeight - geo.h);
      geo.len = geo.max > 0 ? Math.max(MIN_THUMB, (geo.h * geo.h) / (geo.max + geo.h)) : geo.h;
    };
    const update = () => {
      geo.top =
        geo.max > 0 ? (Math.min(geo.max, Math.max(0, currentScroll())) / geo.max) * (geo.h - geo.len) : 0;
      if (geo.top !== last.top || geo.len !== last.len) {
        thumb.style.transform = `translateY(${geo.top}px)`;
        thumb.style.height = `${geo.len}px`;
        last = { ...last, top: geo.top, len: geo.len };
      }
      const y = mode === 'grab' ? geo.top + grab : pointerY;
      if (mode !== 'none' && y !== last.spot) {
        spot.style.transform = `translateY(${y}px)`;
        last.spot = y;
      }
      bar.toggleAttribute('data-empty', geo.max <= 0);
    };
    const remeasure = () => {
      measure();
      update();
    };
    remeasure();

    const setMode = (m: typeof mode) => {
      mode = m;
      bar.dataset.spot = m;
      last.spot = -1;
      update();
    };

    const onScroll = () => update();
    const onMove = (e: PointerEvent) => {
      if (drag) {
        const ratio = geo.max / Math.max(1, geo.h - geo.len);
        jumpToY(Math.min(geo.max, Math.max(0, drag.scroll + (e.clientY - drag.y) * ratio)));
        return;
      }
      pointerY = e.clientY;
      if (mode !== 'hover') setMode('hover');
      else update();
    };
    const onLeave = () => {
      if (!drag) setMode('none');
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (e.clientY >= geo.top && e.clientY <= geo.top + geo.len) {
        // Grab the thumb: the held point stays dark as the thumb moves.
        drag = { y: e.clientY, scroll: currentScroll() };
        grab = e.clientY - geo.top;
        bar.setPointerCapture(e.pointerId);
        bar.dataset.drag = '';
        setMode('grab');
      } else {
        // The track: page toward the click, like a native bar.
        const dir = e.clientY < geo.top ? -1 : 1;
        scrollToY(currentScroll() + dir * geo.h * 0.9);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      drag = null;
      delete bar.dataset.drag;
      if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
      pointerY = e.clientY;
      const r = bar.getBoundingClientRect();
      setMode(e.clientX >= r.left && e.clientX <= r.right ? 'hover' : 'none');
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', remeasure);
    const ro = new ResizeObserver(remeasure);
    ro.observe(document.body);
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerleave', onLeave);
    bar.addEventListener('pointerdown', onDown);
    bar.addEventListener('pointerup', onUp);
    bar.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', remeasure);
      ro.disconnect();
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerleave', onLeave);
      bar.removeEventListener('pointerdown', onDown);
      bar.removeEventListener('pointerup', onUp);
      bar.removeEventListener('pointercancel', onUp);
    };
  }, [on]);

  if (!on) return null;
  return (
    <div
      ref={barRef}
      className="sb"
      data-scrollbar=""
      data-interactive=""
      data-spot="none"
      aria-hidden="true"
    >
      <div ref={thumbRef} className="sb-thumb" />
      <div ref={spotRef} className="sb-spot" />
    </div>
  );
}
