import type { CSSProperties } from 'react';
import { aboutTeaser } from '../../content/profile';
import { sectionById } from '../../content/sections';
import { wire } from '../../content/strings';
import { goToSection } from '../../lib/navigation';
import { useLocale } from '../../state/locale';
import { Section } from '../layout/Section';
import { CvDownloadButton } from '../ui/CvDownloadButton';
import { ChevronDownIcon } from '../ui/Icons';
import { NetButton, ok } from '../ui/NetButton';
import { PacketHead, WireTag } from '../ui/Panel';

const order = (i: number) => ({ '--i': i }) as CSSProperties;

/**
 * Section 0 — hero (#home). Legacy lib/sections/s0_browser_hero.dart + the "About Me" teaser.
 *
 * The hero is the first packet of the request: its header carries the request line (GET / HTTP/1.1).
 * Entrance (once, as the intro hands over; global.css `.hero-rise` / `.hero-fade`): the name rises
 * out of its word masks, then the title, the line and the actions fade up. At rest without motion.
 */
export function Hero() {
  const { t, locale } = useLocale();
  const words = wire.name.split(' ');

  return (
    <Section id="home" headingId="hero-name" fullHeight>
      <div className="grid gap-6 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] @4xl:items-end @4xl:gap-8">
        <div className="panel">
          <PacketHead>
            <WireTag>{sectionById('home').eyebrow}</WireTag>
          </PacketHead>
          <div className="p-7 sm:p-10 @4xl:px-12 @4xl:pt-12 @4xl:pb-11">
            <h1
              id="hero-name"
              aria-label={wire.name}
              className="font-display text-display font-semibold tracking-[-0.035em] text-fg"
            >
              {words.map((w, i) => (
                <span key={w} aria-hidden="true">
                  <span className="hero-rise" style={order(i)}>
                    <span>{w}</span>
                  </span>
                  {i < words.length - 1 ? ' ' : null}
                </span>
              ))}
            </h1>
            <p
              className="hero-fade mt-4 font-display text-h2 font-normal tracking-[-0.01em] text-neon"
              style={order(0)}
            >
              {t.heroTitle}
            </p>
            <p className="hero-fade mt-6 max-w-prose text-lead text-fg-2" style={order(1)}>
              {t.heroSubtitle}
            </p>
            <div className="hero-fade mt-10 flex flex-wrap gap-3 sm:gap-4" style={order(2)}>
              <NetButton
                label={t.heroCtaWork}
                onRequest={() => {
                  goToSection('projects');
                  return ok();
                }}
              />
              <NetButton
                variant="ghost"
                label={t.heroCtaContact}
                onRequest={() => {
                  goToSection('contact');
                  return ok();
                }}
              />
              <CvDownloadButton label={t.downloadCvButton} />
            </div>
          </div>
        </div>

        <aside aria-labelledby="about-teaser-title" className="panel p-7 sm:p-8">
          <h2 id="about-teaser-title" className="label-mono text-warm">
            {t.aboutTeaserTitle}
          </h2>
          <p className="mt-4 text-body text-fg-2">{aboutTeaser[locale]}</p>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              goToSection('about');
            }}
            className="group mt-6 inline-flex items-center gap-2 font-semibold text-neon hover:text-neon-soft"
          >
            <span className="link-draw">{t.aboutTeaserCta}</span>
            <ChevronDownIcon className="transition-transform duration-150 group-hover:translate-y-0.5" />
          </a>
        </aside>
      </div>
    </Section>
  );
}
