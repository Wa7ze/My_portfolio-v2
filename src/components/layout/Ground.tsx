import { useEffect, useRef } from 'react';
import { startGround } from './groundEngine';

interface Ticker {
  add: (fn: () => void) => void;
  remove: (fn: () => void) => void;
}

/**
 * The ground the whole site sits on: an engineering-paper grid that the pointer pulls like a centre
 * of gravity (groundEngine.ts). Fixed, full viewport, below the story stage, never interactive.
 * `ticker`: the page's frame clock (the site passes gsap.ticker, so the ground draws in the same
 * frame as the story camera); default requestAnimationFrame.
 */
export function Ground({ ticker }: { ticker?: Ticker }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return startGround(canvas, ticker);
  }, [ticker]);
  return (
    <canvas
      ref={ref}
      data-ground=""
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-ground size-full"
    />
  );
}
