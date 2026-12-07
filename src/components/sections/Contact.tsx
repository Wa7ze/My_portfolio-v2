import type { ReactNode } from 'react';
import { contactMailto, links, socialLinks } from '../../content/contact';
import { image } from '../../content/images';
import type { UiStrings } from '../../content/strings';
import { sectionById } from '../../content/sections';
import type { SocialLink } from '../../content/types';
import { useLocale } from '../../state/locale';
import { Section, SectionHeading } from '../layout/Section';
import { ExpandIcon, GithubIcon, LinkedinIcon, MailIcon, PhoneIcon, SendIcon } from '../ui/Icons';
import { Img } from '../ui/Img';
import { useLightbox } from '../ui/Lightbox';
import { NetButton, ok } from '../ui/NetButton';
import { NetLink } from '../ui/NetLink';
import { PacketHead, WireTag } from '../ui/Panel';

const tileLabel: Record<SocialLink['id'], keyof UiStrings> = {
  email: 'contactEmailLabel',
  phone: 'contactPhoneLabel',
  linkedin: 'contactLinkedinLabel',
  github: 'contactGithubLabel',
};
const tileIcon: Record<SocialLink['id'], ReactNode> = {
  email: <MailIcon />,
  phone: <PhoneIcon />,
  linkedin: <LinkedinIcon />,
  github: <GithubIcon />,
};

/**
 * Section 6 — contact (#contact). Legacy lib/sections/s6_response_contact.dart: mailto button
 * (no form — nothing is posted anywhere) + social tiles, plus the CV block from the
 * pre-redesign site (preview → full size, PDF download). The main panel is the request's last
 * packet: its header carries the wire (POST /contact).
 */
export function Contact() {
  const { t } = useLocale();
  const openLightbox = useLightbox();
  const cv = image('misc/cv_preview');

  return (
    <Section id="contact" headingId="contact-title">
      <div className="grid gap-6 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="panel">
          <PacketHead>
            <WireTag>{sectionById('contact').eyebrow}</WireTag>
          </PacketHead>
          <div className="p-7 sm:p-10">
            <SectionHeading id="contact-title">{t.contactTitle}</SectionHeading>
            <p className="mt-4 max-w-prose text-lead text-fg-2">{t.contactSubtitle}</p>
            <NetButton
              className="mt-8"
              label={t.contactEmailLabel}
              icon={<SendIcon />}
              onRequest={() => {
                window.location.href = contactMailto;
                return ok();
              }}
            />
            <ul className="mt-10 grid gap-3 @lg:grid-cols-2">
              {socialLinks.map((link) => (
                <li key={link.id}>
                  <NetLink
                    href={link.url}
                    className="group flex items-center gap-4 rounded-md border border-edge bg-base-0/40 p-4 transition-[border-color,transform] duration-150 ease-out-cubic hover:-translate-y-0.5 hover:border-neon"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-neon/10 text-xl text-neon">
                      {tileIcon[link.id]}
                    </span>
                    <span className="min-w-0">
                      <span className="block label-mono text-fg-3">{t[tileLabel[link.id]] as string}</span>
                      <span
                        dir="ltr"
                        className="block truncate font-mono text-mono text-neon group-hover:text-neon-soft"
                      >
                        {link.value}
                      </span>
                    </span>
                  </NetLink>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className="flex flex-col panel p-7 sm:p-8" aria-labelledby="cv-title">
          <h3 id="cv-title" className="font-display text-h2 font-medium tracking-[-0.02em] text-fg">
            {t.cvSectionTitle}
          </h3>
          <p className="mt-2 text-body text-fg-2">{t.cvSectionSubtitle}</p>
          <button
            type="button"
            onClick={() => openLightbox([{ src: cv.full, avif: cv.fullAvif, alt: t.cvSectionTitle }])}
            aria-label={`${t.cvSectionTitle} — ${t.cvSectionSubtitle}`}
            className="group relative mt-6 block overflow-hidden rounded-md border border-edge skeleton hover:border-neon"
          >
            <Img
              src={cv.thumb}
              // ~half the page wide on desktop (707px at 1440): the 1200px original there, the
              // 480px thumbnail on small screens.
              srcSet={`${cv.thumb} 480w, ${cv.full} 1200w`}
              avif={cv.thumbAvif && cv.fullAvif ? `${cv.thumbAvif} 480w, ${cv.fullAvif} 1200w` : undefined}
              sizes="(min-width: 1024px) 50vw, 100vw"
              loading="lazy"
              decoding="async"
              width={480}
              height={621}
              className="aspect-[1200/1552] w-full object-cover object-top group-hover:scale-[1.03]"
            />
            <span className="absolute end-3 top-3 grid size-9 place-items-center rounded-pill bg-base-0/85 text-neon">
              <ExpandIcon />
            </span>
          </button>
          <a
            href={links.cv}
            download={links.cvDownloadName}
            className="mt-6 inline-flex min-h-12 items-center justify-center rounded-md bg-warm px-6 font-semibold text-on-neon shadow-glow-amber transition-[background-color,transform] duration-150 ease-out-cubic hover:-translate-y-px hover:bg-warm-soft active:translate-y-px active:scale-[0.985] active:duration-[90ms]"
          >
            {t.downloadCvTitle}
          </a>
        </aside>
      </div>
    </Section>
  );
}
