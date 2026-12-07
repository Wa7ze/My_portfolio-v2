import { useRef, useState, type ReactNode } from 'react';
import { wire } from '../../content/strings';
import { MOTION, prefersReducedMotion } from '../../lib/motion';
import { centerOf, useEffects } from '../../state/effects';

export interface NetResult {
  ok: boolean;
  status: number;
  label: string;
}
export const ok = (status = 200, label: string = wire.badges.ok): NetResult => ({ ok: true, status, label });

type Variant = 'primary' | 'ghost';

/** Hover steps the button up 1px, a press sinks it 1px below rest at scale .985 (fine pointers). */
const base =
  'relative inline-flex min-h-12 items-center justify-center gap-2.5 rounded-md px-6 font-body text-body font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-out-cubic hover:-translate-y-px active:translate-y-px active:scale-[0.985] active:duration-[90ms] disabled:cursor-progress';
const variants: Record<Variant, string> = {
  primary: 'bg-warm text-on-neon shadow-glow-amber hover:bg-warm-soft',
  ghost: 'border border-edge-strong bg-base-1/50 text-fg hover:border-neon hover:text-neon',
};

/**
 * Every action modeled as a network request (legacy lib/interaction/net_button.dart): a 300ms
 * "handshake" (spinner, disabled) and a floating status badge (`200 OK` green / error red, announced
 * to screen readers). The UI answers before the "server": the action itself starts at once and the
 * handshake plays alongside it (it used to wait 300ms first). Reduced motion skips the handshake.
 */
export function NetButton({
  label,
  icon,
  onRequest,
  variant = 'primary',
  className = '',
}: {
  label: string;
  icon?: ReactNode;
  onRequest: () => NetResult | Promise<NetResult>;
  variant?: Variant;
  className?: string;
}) {
  const [phase, setPhase] = useState<'idle' | 'handshaking' | 'ok' | 'error'>('idle');
  const ref = useRef<HTMLButtonElement>(null);
  const { addBadge } = useEffects();

  async function activate() {
    if (phase !== 'idle') return;
    const reduced = prefersReducedMotion();
    // The action starts now; the handshake is only the look of it.
    const request = Promise.resolve()
      .then(onRequest)
      .catch((): NetResult => ({ ok: false, status: 500, label: wire.badges.error }));
    if (!reduced) {
      setPhase('handshaking');
      await Promise.all([request, new Promise((r) => setTimeout(r, MOTION.handshake))]);
    }
    const result = await request;
    setPhase(result.ok ? 'ok' : 'error');
    if (ref.current) {
      const { x, y } = centerOf(ref.current);
      addBadge(x, y, `${result.status} ${result.label}`, !result.ok);
    }
    setTimeout(() => setPhase('idle'), reduced ? 0 : MOTION.badgeFloat);
  }

  const ring = phase === 'ok' ? 'ring-2 ring-good' : phase === 'error' ? 'ring-2 ring-bad' : '';

  return (
    <button
      ref={ref}
      type="button"
      onClick={activate}
      disabled={phase === 'handshaking'}
      aria-busy={phase === 'handshaking'}
      className={`${base} ${variants[variant]} ${ring} ${className}`}
    >
      {phase === 'handshaking' ? (
        <span
          aria-hidden="true"
          className="size-4 animate-[spin_0.8s_linear_infinite] rounded-pill border-2 border-current border-t-transparent"
        />
      ) : (
        icon
      )}
      <span>{label}</span>
    </button>
  );
}
