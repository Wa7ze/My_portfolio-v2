import type { ReactNode } from 'react';
import { sectionById, sectionTone } from '../../content/sections';
import type { SectionId } from '../../content/types';
import { WireTag } from '../ui/Panel';

/**
 * Shared section layout (legacy lib/sections/section_scaffold.dart): anchor id, base tone, the
 * content column, and the section's heading row.
 *
 * Heading row: the h2, a hairline leader, and the section's English-only protocol line (its "wire":
 * where the request is on its journey) closing the row. Sections whose heading lives inside a panel
 * (Home, Contact) pass no `title` and put the wire into that panel's packet header instead.
 *
 * The per-section fade/slide reveal is gone (2026-12-05): the story is the page's moment, and
 * content is readable the instant a section lands.
 */
export function Section({
  id,
  headingId,
  title,
  subtitle,
  children,
  className = '',
  fullHeight = false,
}: {
  id: SectionId;
  headingId?: string;
  /** The section heading (h2) for the heading row; omit when the heading sits inside a panel. */
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
  fullHeight?: boolean;
}) {
  const def = sectionById(id);

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      data-tone={sectionTone(id)}
      tabIndex={-1}
      className={`relative scroll-mt-16 px-5 py-20 outline-none sm:px-8 md:py-28 ${
        fullHeight ? 'flex min-h-dvh items-center pt-28' : ''
      } ${className}`}
    >
      <div className="@container story-col">
        {title !== undefined && (
          <header data-bi-unit>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <SectionHeading id={headingId ?? `${id}-title`}>{title}</SectionHeading>
              <span
                aria-hidden="true"
                className="hidden h-px min-w-10 flex-1 bg-linear-to-r from-edge to-edge-strong @xl:block rtl:bg-linear-to-l"
              />
              <WireTag>{def.eyebrow}</WireTag>
            </div>
            {subtitle !== undefined && <p className="mt-4 max-w-prose text-lead text-fg-2">{subtitle}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

/** Section-level heading style (Unbounded; size carries it, not weight). */
export function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-h1 font-medium tracking-[-0.025em] text-balance text-fg">
      {children}
    </h2>
  );
}
