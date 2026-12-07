import { featuredCertificates, otherCertificates } from '../../content/certificates';
import { image } from '../../content/images';
import { education, experience, languages, summary } from '../../content/profile';
import { wire } from '../../content/strings';
import type { Certificate } from '../../content/types';
import { useLocale } from '../../state/locale';
import { Section } from '../layout/Section';
import { ExpandIcon, ExternalIcon } from '../ui/Icons';
import { Img } from '../ui/Img';
import { useLightbox } from '../ui/Lightbox';
import { NetLink } from '../ui/NetLink';

/**
 * Section 1 — about (#about). Legacy lib/sections/s1_network_about.dart: summary, current role,
 * education and certificates, plus the Languages block and certificate images that the legacy
 * site defined but no longer rendered (user decision: show all hidden content).
 */
export function About() {
  const { t, locale } = useLocale();
  const job = experience[locale][0];

  return (
    <Section id="about" headingId="about-title" title={t.aboutPageTitle} subtitle={t.aboutPageSubtitle}>
      <div className="mt-10 grid gap-6 @4xl:grid-cols-3">
        <article className="panel p-7 sm:p-8 @4xl:col-span-2" aria-labelledby="summary-title">
          <h3 id="summary-title" className="text-h3 font-semibold text-fg">
            {t.summaryTitle}
          </h3>
          <p className="mt-4 text-body text-fg-2">{summary[locale]}</p>
          {job && (
            <p className="mt-6 flex items-start gap-3 rounded-md border border-edge bg-base-0/40 px-4 py-3 font-mono text-mono text-neon">
              <span
                aria-hidden="true"
                className="mt-[0.45em] size-1.5 shrink-0 rounded-pill bg-good shadow-[0_0_8px_var(--color-good)]"
              />
              <span>
                {job.role} — {job.company} ({job.period})
              </span>
            </p>
          )}
        </article>

        <article className="panel p-7 sm:p-8" aria-labelledby="languages-title">
          <h3 id="languages-title" className="text-h3 font-semibold text-fg">
            {t.languagesTitle}
          </h3>
          <dl className="mt-5 space-y-3">
            {languages[locale].map((l) => (
              <div
                key={l.name}
                className="flex items-baseline justify-between gap-4 border-b border-edge pb-3 last:border-b-0 last:pb-0"
              >
                <dt className="text-fg">{l.name}</dt>
                <dd className="font-mono text-mono text-warm">{l.level}</dd>
              </div>
            ))}
          </dl>
        </article>
      </div>

      <h3 data-bi-unit className="mt-20 font-display text-h2 font-medium tracking-[-0.02em] text-fg">
        {t.educationTitle}
      </h3>
      <ul className="mt-6 grid gap-4 @xl:grid-cols-2">
        {education[locale].map((edu) => (
          <li key={edu.degree} className="panel p-6">
            <p className="font-semibold text-fg">
              {edu.degree} — {edu.field}
            </p>
            <p className="mt-1.5 text-body text-fg-2">{edu.school}</p>
            <p className="mt-1 font-mono text-mono text-fg-3">
              {edu.gpa} · {edu.period}
            </p>
          </li>
        ))}
      </ul>

      <h3
        data-bi-unit
        id="certificates-title"
        className="mt-20 font-display text-h2 font-medium tracking-[-0.02em] text-fg"
      >
        {t.certificatesTitle}
      </h3>
      <p data-bi-unit className="mt-3 text-body text-fg-2">
        {t.certificatesSubtitle}
      </p>
      <CertificateGrid entries={featuredCertificates} featured />
      <h4 data-bi-unit className="mt-12 label-mono text-fg-3">
        {t.otherCertificatesLabel}
      </h4>
      <CertificateGrid entries={otherCertificates} />
    </Section>
  );
}

function CertificateGrid({ entries, featured = false }: { entries: Certificate[]; featured?: boolean }) {
  const { t } = useLocale();
  const openLightbox = useLightbox();
  const all = [...featuredCertificates, ...otherCertificates];

  return (
    <ul className="mt-5 grid gap-4 @lg:grid-cols-2 @4xl:grid-cols-3">
      {entries.map((cert) => {
        const img = image(cert.image);
        return (
          <li key={cert.title} className="flex flex-col overflow-hidden panel">
            <button
              type="button"
              onClick={() =>
                openLightbox(
                  all.map((c) => ({ src: image(c.image).full, avif: image(c.image).fullAvif, alt: c.title })),
                  all.indexOf(cert),
                )
              }
              aria-label={wire.a11y.viewFullSize(cert.title)}
              className="group relative block aspect-[16/10] overflow-hidden border-b border-edge skeleton"
            >
              <Img
                src={img.thumb}
                avif={img.thumbAvif}
                loading="lazy"
                decoding="async"
                width={480}
                height={300}
                className="size-full object-cover object-top group-hover:scale-[1.03]"
              />
              <span className="absolute end-3 bottom-3 grid size-9 place-items-center rounded-pill bg-base-0/80 text-neon opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                <ExpandIcon />
              </span>
            </button>
            <div className="flex flex-1 flex-col p-5">
              <p className={`font-semibold text-fg ${featured ? 'text-lead' : ''}`}>{cert.title}</p>
              <p className="mt-2 text-body text-fg-2">{cert.issuer}</p>
              <p className="mt-1 font-mono text-mono text-fg-3">{cert.date}</p>
              {cert.url && (
                <NetLink
                  href={cert.url}
                  className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 label-mono text-neon hover:text-neon-soft"
                >
                  <span className="link-draw">{t.verificationLinkLabel}</span>
                  <ExternalIcon />
                </NetLink>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
