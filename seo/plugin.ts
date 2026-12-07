import type { Plugin } from 'vite';
import { featuredCertificates, otherCertificates } from '../src/content/certificates';
import { links, socialLinks } from '../src/content/contact';
import { aboutTeaser, education, experience, languages, summary } from '../src/content/profile';
import { projects } from '../src/content/projects';
import { visibleSections } from '../src/content/sections';
import { site } from '../src/content/site';
import { skillGroups } from '../src/content/skills';
import { ui } from '../src/content/strings';
import type { SectionId } from '../src/content/types';

/*
 * Build-time SEO / GEO (search engines and AI crawlers that do not run JavaScript):
 *  - the hidden <main data-prerender> in index.html is filled with the site's English content;
 *  - JSON-LD (WebSite + Person) in <head>;
 *  - /llms.txt and /sitemap.xml (lastmod = build date).
 * Every string comes verbatim from src/content (CLAUDE.md: content is ported 1:1). React replaces
 * the prerendered block on mount, so visitors see no difference.
 */
const t = ui.en;
const NAME = 'Mazen Matran';
const url = site.url;
const abs = (path: string) => new URL(path, url).href;

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
const a = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;

const allSkills = skillGroups.flatMap((g) => g.skills.en);
const school = education.en[0]?.school.split(' — ')[0] ?? '';

function sectionBody(id: SectionId): { title: string; body: string } | null {
  switch (id) {
    case 'home':
      return null; // rendered as the page header
    case 'about':
      return {
        title: t.aboutPageTitle,
        body: [
          `<h3>${esc(t.summaryTitle)}</h3><p>${esc(summary.en)}</p>`,
          `<p>${esc(aboutTeaser.en)}</p>`,
          `<h3>${esc(t.educationTitle)}</h3>`,
          list(education.en.map((e) => `${e.degree}, ${e.field} · ${e.school} · ${e.period} · ${e.gpa}`)),
          `<h3>${esc(t.languagesTitle)}</h3>`,
          list(languages.en.map((l) => `${l.name}: ${l.level}`)),
          `<h3>${esc(t.certificatesTitle)}</h3>`,
          list(
            [...featuredCertificates, ...otherCertificates].map(
              (c) => `${c.title} · ${c.issuer} · ${c.date}`,
            ),
          ),
          `<p>${a(links.cv, t.downloadCvButton)}</p>`,
        ].join(''),
      };
    case 'skills':
      return {
        title: t.skillsTitle,
        body: skillGroups.map((g) => `<h3>${esc(g.name.en)}</h3>${list(g.skills.en)}`).join(''),
      };
    case 'projects':
      return {
        title: t.workPageTitle,
        body: projects
          .map(
            (p) =>
              `<article><h3>${esc(p.title)}</h3><p>${esc(p.summary.en)}</p><p>${esc(p.tags.join(' · '))}</p>` +
              `<p>${esc(p.overview.en)}</p>${p.githubUrl ? `<p>${a(p.githubUrl, t.viewOnGithub)}</p>` : ''}</article>`,
          )
          .join(''),
      };
    case 'experience':
      return {
        title: t.experienceTitle,
        body: experience.en
          .map(
            (e) =>
              `<article><h3>${esc(e.role)}</h3><p>${esc(e.company)} · ${esc(e.period)}</p>${list(e.bullets)}</article>`,
          )
          .join(''),
      };
    case 'contact':
      return {
        title: t.contactTitle,
        body:
          `<p>${esc(t.contactSubtitle)}</p>` +
          `<ul>${socialLinks.map((s) => `<li>${a(s.url, s.value)}</li>`).join('')}</ul>`,
      };
    default:
      return null;
  }
}

function contentHtml(): string {
  const header = `<header><h1>${esc(NAME)}</h1><p>${esc(t.heroTitle)}</p><p>${esc(t.heroSubtitle)}</p></header>`;
  const sections = visibleSections
    .map((s) => {
      const b = sectionBody(s.id);
      return b ? `<section id="${s.id}-static"><h2>${esc(b.title)}</h2>${b.body}</section>` : '';
    })
    .join('');
  return header + sections;
}

function jsonLd(): string {
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${url}#website`, name: site.name, url },
      {
        '@type': 'Person',
        '@id': `${url}#person`,
        name: NAME,
        jobTitle: t.heroTitle,
        description: summary.en,
        url,
        image: site.ogImage,
        sameAs: [links.github, links.linkedin],
        alumniOf: { '@type': 'CollegeOrUniversity', name: school },
        knowsLanguage: languages.en.map((l) => l.name),
        knowsAbout: allSkills,
      },
    ],
  };
  // `<` escaped so the JSON can never close the script element.
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

function llmsTxt(): string {
  const lines = [
    `# ${NAME}`,
    '',
    `> ${summary.en}`,
    '',
    aboutTeaser.en,
    '',
    `## ${t.experienceTitle}`,
    '',
    ...experience.en.flatMap((e) => [
      `### ${e.role}, ${e.company} (${e.period})`,
      '',
      ...e.bullets.map((b) => `- ${b}`),
      '',
    ]),
    `## ${t.workPageTitle}`,
    '',
    ...projects.map((p) =>
      p.githubUrl ? `- [${p.title}](${p.githubUrl}): ${p.summary.en}` : `- ${p.title}: ${p.summary.en}`,
    ),
    '',
    `## ${t.skillsTitle}`,
    '',
    ...skillGroups.map((g) => `- ${g.name.en}: ${g.skills.en.join(', ')}`),
    '',
    `## ${t.educationTitle}`,
    '',
    ...education.en.map((e) => `- ${e.degree}, ${e.field}, ${e.school} (${e.period}), ${e.gpa}`),
    '',
    `## ${t.languagesTitle}`,
    '',
    ...languages.en.map((l) => `- ${l.name}: ${l.level}`),
    '',
    '## Links',
    '',
    `- [Website](${url})`,
    `- [GitHub](${links.github})`,
    `- [LinkedIn](${links.linkedin})`,
    `- [CV (PDF)](${abs(links.cv)})`,
    '',
  ];
  return lines.join('\n');
}

function sitemapXml(): string {
  const lastmod = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${url}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
}

const PLACEHOLDER = /(<main\b[^>]*\bdata-prerender\b[^>]*>)[\s\S]*?(<\/main>)/;

export function seo(): Plugin {
  return {
    name: 'portfolio-seo',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.filename.endsWith('index.html')) return html;
        if (!PLACEHOLDER.test(html)) throw new Error('seo: <main data-prerender> missing in index.html');
        return {
          html: html.replace(PLACEHOLDER, (_m, open: string, close: string) => open + contentHtml() + close),
          tags: [
            {
              tag: 'script',
              attrs: { type: 'application/ld+json' },
              children: jsonLd(),
              injectTo: 'head',
            },
          ],
        };
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt() });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml() });
    },
  };
}
