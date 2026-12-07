# Design system: "Life of a Request"

The visual system as built (2026-12-05). Tokens live in `src/styles/theme.css` (the only place colours,
type, spacing, radii, glows and z-layers are defined); behaviour notes for the story live in
`docs/STORY_DEV.md`. Product truth: `PRODUCT.md`.

## World

A neon city at night seen as a building cross-section: one floor per chapter of the request, a camera
panning down as you scroll. Light is **white-hot neon**: near-white cores, the colour only in a soft
halo. Deep dark edges (vignette) so the neon pops. The whole site sits on an **engineering-paper grid**
the pointer pulls like a centre of gravity.

## Colour

| Role                               | Dark                                                                | Light                         |
| ---------------------------------- | ------------------------------------------------------------------- | ----------------------------- |
| Base tones (alternate per section) | `#0A0A0C` / `#1A1A1E`                                               | `#FAF8F5` / `#DCDCE0`         |
| Text                               | `fg #F4F3F8`, `fg-2`, `fg-3` (all ≥ 4.5:1)                          | `fg #17161C`, `fg-2`, `fg-3`  |
| Neon accent (text, rings)          | `neon #B3FAFF` (cyan core)                                          | `neon #00657A` (deep cyan)    |
| Halo tints (never solid fills)     | cyan `#00F0FF`, pink `#FF2E88`, violet `#B026FF`; lime / amber rare | same, deeper outlines         |
| Warm action                        | `warm #FFD27A` (primary button)                                     | `warm #8A5200`                |
| Status                             | `good #5EF0A8`, `bad #FF7A85`                                       | `good #146B40`, `bad #B3263A` |

Body text never glows. Glows are at most two static layers. The SHIP word stays the brightest red.

## Type

| Face                                      | Use                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Unbounded** (variable)                  | Name, h1 / h2 section headings. Weight 500–600; size carries hierarchy; tracking −0.025…−0.035em. |
| **Tilt Neon** (400)                       | The header brand and the story's neon signs: letters drawn as tubes.                              |
| **Space Grotesk** (variable)              | Body, lead, card titles (h3, 600), buttons.                                                       |
| **JetBrains Mono** (variable)             | Wire text, data (dates, GPA, timings), code, chips. Never as a "technical" costume for names.     |
| **Alexandria** / **IBM Plex Sans Arabic** | Arabic display / Arabic body (400, 600).                                                          |

Base size: `html { font-size: 110% }` (user decision 2026-12-07), so every rem below is 10% larger than
its number. Scale: `--text-display` clamp(2.375 → 4.75rem), `h1` 1.625 → 2.5rem, `h2` 1.375 → 2rem, `h3` 1.15 →
1.4rem, `lead`, `body` 1rem / 1.7, `mono` 0.875rem, `label` 0.75rem uppercase mono.

Unbounded arrives after the first paint; until then a local Arial sized to its widths
(`'Unbounded Fallback'`) holds every line break, so the swap never moves the layout.

## Components

- **Panel**: glass over the story (backdrop blur on the HIGH tier only; a solid tint below), hairline
  edge, faint neon card glow; brighter edge on hover. Radius `lg` (1.25rem).
- **Packet**: a panel whose first child is a **packet head**: a header strip (mono wire text at the
  start, Pak's three LED bytes, cyan / pink / lime, at the end). Used where wire text exists: hero,
  skills, projects, experience, contact, footer, 404.
- **Wire tag**: a section's protocol line, uppercase mono in neon with a solid block cursor. It closes
  the section's heading row (with a hairline leader) or opens a packet head. Never a kicker above a
  heading.
- **Buttons**: primary (warm fill, amber glow), ghost (hairline, tinted fill), CV download (neon
  outline). Hover steps up 1px; press sinks 1px at scale .985 (150 / 120 / 90 ms).
- **Links**: neon text with a drawn 1px underline on hover / focus (`link-draw`).
- **Chips**: pill, mono, hairline (amber variant for project tags).
- **Images**: `<Img>` with a static grid skeleton until loaded, AVIF first, fade in; photos zoom 1.03
  inside their frame on hover; link tiles lift 2px.
- **Scrollbar** (`NeonScrollbar.tsx`, fine pointers): the page's own 12px bar, a white-hot neon thumb on
  the section's dark track; the point under the pointer darkens, the held point stays dark while
  dragging; the cursor draws over it.
- **Status lines**: a small LED dot (good / bad) + mono text (current role, response time, 404 route).

## Motion

- **The story** is the page's authored moment: scroll-scrubbed, rewinds exactly (`STORY.md`).
- **Hero entrance** (once, as the intro hands over): the name rises out of word masks (700ms, 80ms apart),
  then title, line, actions and teaser fade up 12px; the header's LED bytes blink on in turn.
- **Section build-ins** (`lib/buildIn.ts`, CSS "Section build-ins"): every piece builds on its own
  when its top passes 80% of the viewport (once per visit, and again on a nav jump): its skeleton
  (panel shell with placeholder bars) holds ~450 ms, then the section's own build (~1.6–2 s; pieces
  starting together are 160 ms apart). About **decodes** (lines wipe in behind a neon caret); Skills
  **loads** (a neon fill runs through the chips); Projects **deals** cards out of a small tilt;
  Approach **stacks**; Experience draws its **timeline** and drops entries onto it; Contact **powers
  on** like neon; the footer's FIN packet **slides in** and blinks its LED bytes. Transforms,
  opacity and clip-path only, no layout shift; plain without JS and under reduced motion.
- **Pak TV** (`components/ui/Lightbox.tsx`): every full-size image is shown on Pak's face. The head
  flies out of the story toward the viewer (850 ms) until his thin white-hot LED edge (no bezel) runs
  round nearly the whole view; LED bytes on the edge, the antenna running off the top. Each picture
  is Pak's face shape at ~72% of the height, centred, zoomed to fill when its shape is close. The
  screen powers on like a CRT; power (top right) turns him off (picture collapses to a dot, the head
  flies home). Skip buttons sit on his side edges and sink 3 px when pressed. On pointer devices the
  neighbouring pictures peek in either side (hover pulls the reel 24 px toward them); changes
  slide 450 ms, never wrap. Click / tap zooms a picture 2.5× (again to fit), Ctrl + wheel zooms 1–6×,
  drag or wheel pans; the cursor ring shows + / −. Phones: one picture at a time. Reduced motion: fades.
- **Language switch** (`lib/localeMorph.ts`): the pieces on screen glide to their places in the other
  language while their words glitch into it; the story slides out the way the new language reads
  from and its mirrored side slides in from the other edge. 1.6 s; reduced motion: a cross-fade.
- **Theme switch** (`state/theme.ts`): a view transition cross-fades the whole page into the other
  theme over 700 ms (instant without view transitions or under reduced motion).
- **Ground**: damped springs, sleeps when still. Pings ripple through it.
- **Pak's moods**: gaze, sleep / wake, dizzy, wink (time-based, never on the scrubbed timeline).
- Reduced motion: static key frames, no intro, no moods, a still grid.
- **Phones (stopgap)**: touch screens under 1024 px get no story and no motion at all (`isPhoneLite`,
  `<html data-lite>`), until a phone version is designed.

## Layers (bottom → top)

ground (tone + grid) → story stage (bands) → content → nav → scrollbar → effects → grain → cursor ink → terminal.

## Mascot

Pak 2.0: a network packet as a small device: graphite squircle shell with a white-hot cyan rim,
a light header cap carrying three LED bytes, an antenna with a hot-pink bead, side ports, a glass
visor with LED-capsule eyes. Expressions and moods are LED shapes. 2D: `src/story/pak/PakHead.tsx`;
3D (404): `src/pak3d/pakModel.ts`.
