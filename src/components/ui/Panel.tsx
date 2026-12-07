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

/**
 * An English-only protocol line (the section's "wire": GET / HTTP/1.1, TLS 1.3 handshake ok, …), set
 * like a request on the wire with a solid neon block cursor. Always LTR. It closes a section's
 * heading row or opens a packet header; it is never a kicker above a heading.
 */
export function WireTag({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p dir="ltr" className={`wire-tag ${className}`}>
      <span>{children}</span>
      <span aria-hidden="true" className="wire-cursor" />
    </p>
  );
}

/**
 * A packet header: the top strip of a panel, like Pak's header cap. Wire text at the start, the three
 * LED "bytes" of Pak's cap at the end. Panels with a head are packets: header + payload.
 */
export function PacketHead({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`packet-head ${className}`}>
      <div className="min-w-0 flex-1">{children}</div>
      <span aria-hidden="true" className="packet-bytes">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'amber' }) {
  const toneClass =
    tone === 'amber'
      ? 'border-warm/40 text-warm-soft bg-warm/5'
      : 'border-edge-strong text-fg-2 bg-base-1/40';
  return <li className={`rounded-pill border px-3 py-1 font-mono text-mono ${toneClass}`}>{children}</li>;
}
