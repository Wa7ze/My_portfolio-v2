# CLAUDE.md — Portfolio rebuild (v2)

This repo is a from-scratch rebuild of Mazen's portfolio as a web-native site. The previous site is a
Flutter web app. Every rule below applies in every session.

## Hard rules

- **Never run `git commit` or `git push`** unless the user explicitly says to in that message.
- **Never modify the Flutter source.** The legacy Flutter app is READ-ONLY source material:
  - `./legacy/`: the Flutter files that were in this repo (moved there on 2026-11-27). Gitignored.
  - `../My_portfolio`: the original Flutter repo (remote `Wa7ze/My_portfolio`). It has uncommitted
    WIP scenes; never touch it.
  - To build or run the legacy site, copy `./legacy` to a scratch directory first, so nothing is
    written inside it.
- `./legacy` must stay listed in `.gitignore`.
- Never change Netlify settings. Deploy steps for the user are in `DEPLOY.md`.
- **Use plan mode before writing code** for each new phase or feature.
- Content is ported 1:1 (verbatim) from `CONTENT_INVENTORY.md`. Do not reword, drop or invent content.
  Anything uncertain is marked `[?]` in the inventory and asked about, not guessed.
- **Change log:** whenever the user asks for a change that affects the story or the site's design or
  behavior and it is not in `STORY.md`, log it in `docs/CHANGES_LOG.md` (date, what changed, files).
  When the user attaches a new `STORY.md`, compare it against `docs/CHANGES_LOG.md` and the current
  code first, list any conflicts, and ask before reverting anything.

## Stack

- Vite + React + TypeScript (`strict: true`).
- Tailwind CSS for layout and styling. **All design tokens live in one theme file**
  (colors, type scale, spacing, radii, shadows, blur, z-index); components use tokens, never raw hex.
- GSAP with ScrollTrigger and MotionPathPlugin (installed and registered from the start; used by the
  scroll story).
- Lenis for smooth scrolling, synced with ScrollTrigger:
  `lenis.on('scroll', ScrollTrigger.update)`, Lenis driven by `gsap.ticker`
  (`gsap.ticker.add((t) => lenis.raf(t * 1000))`), and `gsap.ticker.lagSmoothing(0)`.
- ESLint + Prettier.

## Architecture

- `src/content/*.ts` — all site content as typed data (projects, experience, skills, education,
  certificates, links, UI strings, per-locale text). Components never hardcode copy.
- `src/components/sections/` — one component per page section. Semantic HTML (`header`, `nav`,
  `main`, `section`, `footer`), accessible: alt text, visible focus states, keyboard navigation,
  `aria-label` on icon-only links/buttons, respects `prefers-reduced-motion`.
- Assets: copied with the **same filenames** into `src/assets/` (imported, hashed) or `public/`
  (stable URLs: CV PDF, favicon, manifest icons, OG image). Raster images are optimized to WebP;
  originals are kept for the PDF and icons.
- SEO: all legacy meta/OG tags, favicon and manifest ported; plus `sitemap.xml` and `robots.txt`.
- Deploy: same host and domain as the Flutter site (see inventory, "Hosting/deploy").
- Responsive targets: 375px, 768px, 1280px, 1920px.

### Scroll story foundation

**Story docs: two files with different jobs.**

- `STORY.md` (repo root) is the user's **story spec**: _what_ to build. It is owned by the user.
  **Never overwrite, restructure or reformat it.** Put notes in `docs/STORY_DEV.md` instead. It is listed
  in `.prettierignore` so `npm run format` never touches it.
- `docs/STORY_DEV.md` holds the **plumbing and legacy notes**: _how_ to build (StoryStage, master
  timeline, scene contract, debug overlay, legacy Pak/request-path inputs).
- **Rule: before any story work, read `CLAUDE.md`, `STORY.md` and `docs/STORY_DEV.md`, in that order.**
  Where they conflict, `STORY.md` wins on what the story is, and `CLAUDE.md` wins on project rules.

Plumbing summary (details in `docs/STORY_DEV.md`):

- `StoryStage` — fixed, full-viewport layer **behind** all content (`pointer-events: none`,
  z-index below content) holding one full-screen SVG.
- `useStoryProgress` — one master GSAP timeline (duration 1 = story time) driven by page scroll: a
  ScrollTrigger on `document.body` maps scroll onto story time through knots measured from the real
  section positions (`src/story/lib/scrollMap.ts`, no pinning) and eases toward it with a smoothed scrub
  (`STORY_SCRUB_SMOOTHING`); nav jumps set the target scene's first frame directly.
- Debug overlay, enabled by `?debug` in the URL: current progress, ScrollTrigger markers, and a
  slider that scrubs the master timeline.
- `src/story/scenes/` — each scene exports its SVG content and a function
  `(tl, range: [start, end]) => void` that adds its tweens to the master timeline at its progress
  range. `scenes/index.ts` registers them.

## Design direction

The content is ported 1:1, but the visual design is new.

- Palette: STORY.md "Color system: monochrome base, neon city" (user decision 2026-11-30, replacing
  the navy palette): sections alternate black `#0A0A0C` / grey `#1A1A1E` (dark) and sugar white
  `#FAF8F5` / darker grey `#DCDCE0` (light), lit by white-hot neon (cyan `#00F0FF`, hot pink
  `#FF2E88`, violet `#B026FF`; lime and amber rare) used as halos, never solid fills.
  Tokens: `src/styles/theme.css`; contrast: `node scripts/contrast.mjs`.
- Content sits in readable panels (subtle glass/backdrop blur, soft borders), because the animated
  story plays behind it. Text must stay readable over a busy background (check contrast).
- Clear type scale, generous spacing, subtle film-grain overlay.

## Decisions (user-confirmed, 2026-11-27)

- Live URL: https://mazenportfolio.netlify.app/. The new site takes over the same Netlify site.
- **Dark (default) + light theme**, toggled in the header and remembered in localStorage (user
  decision 2026-11-30; this reverses the earlier "dark navy only" decision).
- **Approach section hidden** (`src/content/approach.ts` → `visible: false`) until the user supplies
  real principles. Its placeholder copy is kept in data.
- Shown although legacy no longer rendered them: Languages, CV preview + download block,
  certificate images, and the "open to opportunities" teaser.
- Site icons = Pak's main head (neutral, no glasses), rendered in 3D by `npm run pak:sprites` (`scripts/pak-sprites.mjs`)
  from the shared model (`src/pak3d`); this replaced the `<mm/>` monogram (user decision 2026-11-28). The manifest
  uses the dark base colour `#0A0A0C`.
- The footer "Built with …" line describes the new React/TS/GSAP stack.
- Projects (user decision 2026-12-06): the section is titled "Projects" / "المشاريع" (was "My Work";
  `#work` still resolves to `#projects`), and only Outfitly and Helpdesk are kept (the others stay in
  git history; `npm run assets` only regenerates the kept folders).
- The terminal's `open github|linkedin|cv` actually opens the link (a legacy bug, fixed).
- Pak (the mascot), the request path, layer tints and traceroute are **not ported** as legacy UI. They
  belong to the story (spec: `STORY.md`; legacy notes: `docs/STORY_DEV.md`). The background grid
  returned in a new form on 2026-12-05 (see below).
- Site name: `Mazen's Life of a Request` (manifest name and short_name, `og:site_name`, JSON-LD;
  user decision 2026-11-28). Page title (tab + Google headline):
  `Mazen Matran | Software Engineer · Life of a Request` (user decision 2026-12-05). Arabic tab title:
  `مازن: حياة طلب`, set at runtime with the locale. No em dash.
- Google Analytics 4 behind a consent banner (user decision 2026-12-05): nothing loads and no cookie is
  set before Accept; off while `site.gaMeasurementId` is empty (`src/lib/analytics.ts`).
- English-only "wire" text (protocol eyebrows, badges, toasts, terminal, 404, teardown) stays
  English in both locales, as on the legacy site. Arabic switches `<html dir="rtl">`. Use logical
  CSS properties (`ms-`, `pe-`, `start-`, …), never left/right.

## Phases

1. Content inventory → `CONTENT_INVENTORY.md`, then stop for review.
2. Build and port (after the inventory is approved).
3. Parity check against the inventory: screenshots, production build, Lighthouse scores.

## Decisions (user-confirmed, 2026-12-05: the reimagining pass)

- **Gravity-grid ground**: the whole site sits on an engineering-paper grid (`components/layout/Ground.tsx`,
  `groundEngine.ts`, bus `lib/ground.ts`) drawn BEHIND the story: it paints each floor's base tone (split
  behind the opaque slab between floors; the story's `ToneWash` / `Backdrop` no longer fill) and its
  grid pans with the walls (bg parallax) and zooms with the intro. The pointer is a centre of gravity
  (damped springs pull, light and tug the lines); pings ripple through it. Redraws only while
  something moves; tiers and reduced motion scale it down.
- **Cursor ink**: the moving-pointer trail is gone. Only press-and-drag drawing leaves ink.
- **Pak 2.0**: the head is reimagined (a packet device: header cap with LED bytes, antenna, side
  ports, glass visor, LED eyes). This overrides STORY.md's "same look as the legacy Pak". Every
  `pakIds` group and the 110 × 86 footprint are kept, so scenes and arm contacts are unchanged.
  **Interactive moods** are layered on the story head (overrides "moods are not part of this pass"):
  gaze follows the pointer, sleep at the 408 idle timeout, startled on reconnect, dizzy on the 429
  rate limit, wink on external links (`story/pak/moods.ts`, never on the scrubbed timeline).
- **Type**: Unbounded (display: name, h1/h2), Tilt Neon (header brand + the story's neon signs),
  Alexandria (Arabic display), Space Grotesk (body, card titles), JetBrains Mono (wire text, code),
  IBM Plex Sans Arabic 400/600 (Arabic body). All self-hosted.
- **Wire, not kickers**: a section's protocol line closes its heading row (or opens a panel's packet
  header on Home, Contact and the footer); panels that carry wire text are packets (header strip with
  Pak's three LED bytes). The per-section fade/slide reveal is removed.
- **404**: Pak 2.0 in 3D (three.js, 404 page only, lazy), built with the img2threejs reconstruction
  passes from the 2D head (`src/pak3d/pakModel.ts` is generated; spec and evidence in the
  gitignored `.img2threejs/`). 2D fallback without WebGL; one still frame under reduced motion.
- **Performance**: NetButton starts its action at once (the handshake plays alongside); AVIF twins of
  every raster image via `<picture>`; image skeletons; the story chunk is modulepreloaded; HTML
  comments are stripped from shipped pages; Core Web Vitals go to GA4 only after analytics consent.
  The display face (Unbounded) loads at the boot hand-off behind a size-matched local fallback, so it
  never delays the first paint or shifts the layout (`lib/displayFont.ts`); don't import it statically
  in `main.tsx`.
