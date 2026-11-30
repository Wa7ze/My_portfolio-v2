import type { ElementType, ReactNode } from 'react';

/** Glass panel: readable surface over the animated story (token-driven `panel` utility). */
export function Panel({
  as: Tag = 'div',
  className = '',
  children,
}: {
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return <Tag className={`panel ${className}`}>{children}</Tag>;
}

/** English-only protocol label above each section heading. Always LTR. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p dir="ltr" className="mb-5 inline-flex items-center gap-2 label-mono text-neon">
      <span aria-hidden="true" className="size-1.5 rounded-pill bg-neon shadow-glow-cyan" />
      {children}
    </p>
  );
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'amber' }) {
  const toneClass =
    tone === 'amber'
      ? 'border-warm/40 text-warm-soft bg-warm/5'
      : 'border-edge-strong text-fg-2 bg-base-1/40';
  return <li className={`rounded-pill border px-3 py-1 font-mono text-mono ${toneClass}`}>{children}</li>;
}
