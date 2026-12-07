import { useId, useRef, useState } from 'react';
import { image } from '../../content/images';
import { projectJson, projects, responseTimeMs } from '../../content/projects';
import { wire } from '../../content/strings';
import type { Project } from '../../content/types';
import { scrollToElement } from '../../lib/smoothScroll';
import { useLocale } from '../../state/locale';
import { Section } from '../layout/Section';
import { ChevronDownIcon, ChevronLeftIcon, ExternalIcon } from '../ui/Icons';
import { Img } from '../ui/Img';
import { useLightbox } from '../ui/Lightbox';
import { NetLink } from '../ui/NetLink';
import { Chip, PacketHead } from '../ui/Panel';

/**
 * Section 3 — projects (#projects). Legacy lib/sections/s3_api_projects.dart: cards as
 * `GET /projects/<slug>` endpoints; the request line (the packet header) toggles an in-place case
 * study, and the status bar closes the card. One open at a time.
 */
export function Projects() {
  const { t } = useLocale();
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <Section id="projects" headingId="projects-title" title={t.workPageTitle} subtitle={t.workPageSubtitle}>
      <ul className="mt-10 grid gap-6">
        {projects.map((p) => (
          <ProjectCard
            key={p.slug}
            project={p}
            expanded={expanded === p.slug}
            onToggle={() => setExpanded((cur) => (cur === p.slug ? null : p.slug))}
          />
        ))}
      </ul>
    </Section>
  );
}

function ProjectCard({
  project,
  expanded,
  onToggle,
}: {
  project: Project;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { t, locale } = useLocale();
  const openLightbox = useLightbox();
  const bodyId = useId();
  const cardRef = useRef<HTMLLIElement>(null);
  const cover = image(project.cover);
  const gallery = project.gallery.map((key, i) => ({
    src: image(key).full,
    avif: image(key).fullAvif,
    thumb: image(key).thumb,
    thumbAvif: image(key).thumbAvif,
    alt: `${project.title} — ${i + 1}`,
  }));

  return (
    <li
      ref={cardRef}
      className={`overflow-hidden panel transition-[border-color] duration-300 ${expanded ? 'border-warm/50' : ''}`}
    >
      <PacketHead>
        <button
          type="button"
          dir="ltr"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
          className="group flex w-full items-center gap-3 rounded-sm py-0.5 text-start hover:text-fg"
        >
          <span className="font-bold text-good">{wire.projectMethod}</span>
          <span className="min-w-0 truncate text-fg-3 transition-colors duration-150 group-hover:text-fg-2">
            /projects/{project.slug}
          </span>
          <ChevronDownIcon
            className={`ms-auto shrink-0 text-lg text-fg-3 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
      </PacketHead>

      <div className="grid @2xl:grid-cols-[minmax(0,1fr)_17rem] @4xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="p-6 sm:p-8">
          <h3 className="text-h3 font-semibold text-fg">{project.title}</h3>
          <p className="mt-3 text-body text-fg-2">{project.summary[locale]}</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {project.tags.map((tag) => (
              <Chip key={tag} tone="amber">
                {tag}
              </Chip>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => openLightbox(gallery, Math.max(0, project.gallery.indexOf(project.cover)))}
          aria-label={wire.a11y.viewFullSize(project.title)}
          className="group relative hidden overflow-hidden border-s border-edge skeleton @2xl:block"
        >
          <Img
            src={cover.thumb}
            avif={cover.thumbAvif}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full object-cover object-top group-hover:scale-[1.03]"
          />
        </button>
      </div>

      <div
        id={bodyId}
        hidden={!expanded}
        className="border-t border-edge bg-base-0/40 px-6 pt-6 pb-2 sm:px-8"
      >
        <h4 className="label-mono text-warm">{t.projectOverview}</h4>
        <p className="mt-3 max-w-[72ch] text-body text-fg-2">{project.overview[locale]}</p>
        <pre
          dir="ltr"
          className="mt-6 overflow-x-auto rounded-md border border-edge bg-base-0/80 p-4 font-mono text-mono text-neon-soft"
        >
          {projectJson(project)}
        </pre>
        <h4 className="mt-8 label-mono text-warm">{t.projectGallery}</h4>
        <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-3">
          {gallery.map((img, i) => (
            <li key={img.src} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => openLightbox(gallery, i)}
                aria-label={wire.a11y.viewFullSize(img.alt)}
                className="group block h-28 w-44 overflow-hidden rounded-sm border border-edge skeleton hover:border-neon sm:h-32 sm:w-52"
              >
                <Img
                  src={img.thumb}
                  avif={img.thumbAvif}
                  loading="lazy"
                  decoding="async"
                  className="size-full object-cover object-top group-hover:scale-[1.03]"
                />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => {
            onToggle();
            if (cardRef.current) scrollToElement(cardRef.current);
          }}
          className="mt-4 mb-4 inline-flex items-center gap-1.5 label-mono text-fg-2 hover:text-neon"
        >
          <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
          <span className="link-draw">{t.backToProjects}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-edge px-6 py-4 sm:px-8">
        {project.githubUrl && (
          <NetLink
            href={project.githubUrl}
            className="inline-flex items-center gap-1.5 label-mono text-neon hover:text-neon-soft"
          >
            <span className="link-draw">{t.viewOnGithub}</span>
            <ExternalIcon />
          </NetLink>
        )}
        <span dir="ltr" className="ms-auto inline-flex items-center gap-2 label-mono text-good">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-pill bg-good shadow-[0_0_8px_var(--color-good)]"
          />
          {wire.responseTime(responseTimeMs(project.slug))}
        </span>
      </div>
    </li>
  );
}
