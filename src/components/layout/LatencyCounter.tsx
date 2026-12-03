import { wire } from '../../content/strings';
import { latencyMs, useScrollState } from '../../state/scrollStore';

/**
 * Fixed latency readout (legacy lib/widgets/latency_counter.dart): 12ms at the top of the page,
 * 1380ms at the bottom; freezes to a green "Round trip: x.xxs" once the end of the page is reached.
 * Pinned to the inline-end side, so it mirrors in RTL. Decorative for assistive tech.
 *
 * Its text changes on every scroll frame, so it is isolated (STORY.md "Performance budget"): a
 * fixed-size, `contain: strict` box, so a new number only re-lays out the box itself, never the
 * page around it.
 */
export function LatencyCounter() {
  const progress = useScrollState((s) => s.progress);
  const ended = useScrollState((s) => s.ended);
  const roundTrip = useScrollState((s) => s.roundTripMs);

  const label = ended
    ? wire.roundTrip(((roundTrip ?? latencyMs(progress)) / 1000).toFixed(2))
    : wire.latency(latencyMs(progress));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed end-4 bottom-4 z-nav flex h-10 w-64 items-end justify-end contain-strict md:top-20 md:bottom-auto md:items-start"
    >
      <div
        dir="ltr"
        className={`rounded-pill border px-3 py-1 font-mono text-mono whitespace-nowrap tabular-nums backdrop-blur-md transition-colors ${
          ended ? 'border-good/60 bg-base-0/80 text-good' : 'border-edge bg-base-0/70 text-fg-3'
        }`}
      >
        {label}
      </div>
    </div>
  );
}
