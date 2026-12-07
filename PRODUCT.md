# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Recruiters and hiring managers** screening Mazen for a role: they skim the first screen, the work and
  the experience, and want the CV and a way to get in touch within seconds.
- **Engineers and technical leads** judging his craft: they open the case studies, read the stack and
  notice how the site itself is built (it is one of the listed projects).

Inferred from the content and the "open to opportunities" teaser; confirmed with the redesign plan on
2026-12-05.

## Product Purpose

A bilingual (English / Arabic) portfolio for Mazen Matran, software engineer, that leads to full-time,
part-time or traineeship roles in web, app or game development. Success: a visitor understands who he
is, sees real shipped work, and downloads the CV or makes contact.

## Positioning

The site tells its own story: "Life of a Request". A request travels from an idea to a delivered product
through a scroll-driven illustrated story, carried by Pak, a network-packet mascot. Every section is one
hop of that request (its protocol line is the section's "wire"). A neighbouring portfolio could copy the
dark neon look, not a story that is also the site's structure.

## Operating Context

Desktop and phone, English and Arabic (RTL), dark (default) and light themes. Often opened from a CV
link or LinkedIn. Must run on weak office PCs and mid-range phones (adaptive quality tiers).

## Capabilities and Constraints

- Content is ported 1:1 from `CONTENT_INVENTORY.md`; nothing is reworded or invented.
- The story spec is `STORY.md` (owned by Mazen); project rules are in `CLAUDE.md`.
- Static site on Netlify; no backend. Analytics only after consent.
- Interactions modelled as network events: requests with a handshake and status badges, pings on empty
  clicks, rate limiting, an idle timeout, a teardown footer, a hidden terminal.

## Brand Commitments

- Site name "Mazen's Life of a Request"; header brand "Life of a Request" / "حياة طلب".
- Pak is the mascot (site icons are his head).
- Palette: monochrome base (black / grey, sugar white / darker grey) lit by white-hot neon (cyan, hot
  pink, violet; lime and amber rare). See `DESIGN.md`.
- English-only "wire" text in both locales.

## Evidence on Hand

Real projects with screenshots (`src/assets/images/`), certificates, the CV PDF (`public/cv.pdf`), work
experience, education, languages. No testimonials or metrics beyond what the content inventory lists;
none may be invented.

## Product Principles

1. The story is the hero; content stays readable on top of it at every scroll position.
2. Everything is part of the request's journey: copy, chrome and interactions speak the wire.
3. Fast and smooth on modest hardware beats extra decoration.
4. Equal care for Arabic (RTL) and both themes.

## Accessibility & Inclusion

WCAG AA contrast on both themes (`node scripts/contrast.mjs`), full keyboard navigation with visible
focus, `prefers-reduced-motion` honoured everywhere (static key frames, no intro, no moods), semantic
landmarks, alt text and labelled icon buttons.
