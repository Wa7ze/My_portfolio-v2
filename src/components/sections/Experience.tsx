import { experience } from '../../content/profile';
import { wire } from '../../content/strings';
import { useLocale } from '../../state/locale';
import { Section } from '../layout/Section';
import { PacketHead } from '../ui/Panel';

/**
 * Section 5 — experience (#experience). Legacy lib/sections/s5_database_experience.dart: result rows.
 * Each row is a packet: the row number and period in the header, the role and its work below.
 */
export function Experience() {
  const { t, locale } = useLocale();

  return (
    <Section id="experience" headingId="experience-title" title={t.experienceTitle}>
      <ol className="relative mt-10 grid gap-6">
        {/* The build-in's timeline (lib/buildIn.ts): a neon line drawn down the start edge as the
            entries drop onto it. Hidden at rest. */}
        <span
          data-bi-line=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-3 -start-3 w-0.5 rounded-pill bg-neon opacity-0"
        />
        {experience[locale].map((job, i) => (
          <li key={job.company} className="panel">
            <PacketHead>
              <div className="flex flex-wrap items-center gap-3">
                <span dir="ltr" className="rounded-sm bg-warm/10 px-2 py-0.5 label-mono text-warm">
                  {wire.experienceRowLabel(i + 1)}
                </span>
                <span className="ms-auto text-fg-3">{job.period}</span>
              </div>
            </PacketHead>
            <div className="p-6 sm:p-8">
              <h3 className="text-h3 font-semibold text-fg">{job.role}</h3>
              <p className="mt-1 text-body text-fg-2">{job.company}</p>
              <ul className="mt-6 grid gap-3">
                {job.bullets.map((b) => (
                  <li key={b} className="flex gap-3 text-body text-fg-2">
                    <span aria-hidden="true" dir="ltr" className="shrink-0 font-mono text-warm">
                      {wire.experienceBulletPrefix.trim()}
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
