# STORY_DEV.md: story plumbing and legacy notes

Status: **all six sections built as placeholders, eighth pass** (2026-12-01). Pass 4: PACING (30
viewport heights of scroll, story spacers, glide speed profile, scrub 1.3), a real arm rig (bone
chains, 2-bone IK on hand targets, joint limits, contact, desk clearance), Section 4 ending on the
relief pose. Pass 5: detailed bodies and clothing (`parts/body.tsx`), the fixed arm depth order (near /
right arm in front of the head via the `near` layer), the dev outfits (black on black at the desk, suit +
heart shorts in the meeting) and a true thumbs up. Pass 6: the shock races through pre-placed wires
(S0), the signal travels one smooth arc with radio-wave rings (S1), detailed props (monitors, the white
glass-panel PC, the RGB keyboard and mouse, the satellite, the headset and desk mic) and the shared
finished product (S3 wireframe → S4 monitors → S5 client screen). Pass 7: the colour system (monochrome
base alternating per section, neon city, failing-tube flicker), the light theme + header toggle, half the
section spacing with HOLDS keeping the story speed, a bigger header title, the desk order PC | MAIN |
SECONDARY with no overlaps. Pass 8: NO PINNING (scenes tied to the real content sections, trips in the
gaps), navigation sync (nav jumps show the scene's first frame, nothing replays), a plain SHIP press (all
burst / shake code deleted), one neon text sign per scene, the neon scrollbar. Pass 9 (2026-12-05, the
reimagining pass; decisions in CLAUDE.md): the gravity-grid GROUND under the stage (it now paints the
floor tones), Pak 2.0 (a reimagined head) with interactive MOODS, the signs set in Tilt Neon, the cursor's
moving trail removed. Awaiting review section by section.

> The story **spec** (what to build) is [`STORY.md`](../STORY.md) at the repo root, maintained by Mazen.
> This file is the **how**: architecture, scene contract and legacy inputs. Read CLAUDE.md, STORY.md and
> this file before any story work.

## Architecture

| Piece           | File                                | Notes                                                                                                                                                                                                                          |
| --------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stage           | `src/story/StoryStage.tsx`          | Fixed, full viewport, `z-story`, `pointer-events: none`, `aria-hidden`. Stacked composited **bands**, each an `<svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">` (see Performance). Dimmed below 1024px.     |
| Tuning          | `src/story/config.ts`               | `STORY_SCRUB_SMOOTHING`, `LENIS_LERP`, `STORY_MIN_OWN`, `SIGN_POWER_ON`. `?debug` sliders override the first two.                                                                                                              |
| Layout frame    | `src/story/layout.ts`               | `#story-frame`: focal box → the story's focal area (right; left in RTL), scaled, mirrored in RTL. `safeRange()` = the visible local x range minus the 4% margins.                                                              |
| World + camera  | `src/story/world.ts`, `journey.tsx` | Vertical: scene _i_ is a floor at world y = _i_ × 1080. A scrubbed camera pans DOWN between floors while the head travels on the line.                                                                                         |
| Journey         | `src/story/journey.tsx`             | Builds the ONE `#guide-line` through every head point, the ONE head (`#pak`, always on the line) and the camera.                                                                                                               |
| Master timeline | `src/story/useStoryProgress.tsx`    | Duration **1** (= story time). Scroll → story time via `lib/scrollMap.ts`, eased over `STORY_SCRUB_SMOOTHING`. Nav jumps. `gsap.matchMedia()` (full/reduced). Rebuilt when the safe range changes.                             |
| Intro           | `src/story/intro.ts`                | Section 0 part A: time-based, ~3s; the client thinks (hand on chin) in the flicker, then "I've got it!" as the bulb lights. `lenis.stop()` while playing; scrolling skips it.                                                  |
| Pak             | `src/story/pak/PakHead.tsx`         | Pak 2.0 (pass 9): a packet device (cap + 3 LED bytes, antenna, side ports, glass visor, LED-capsule eyes); same 110 × 86 footprint and `pakIds` as the legacy port, plus `jolt`, `face`, `gaze`, mood faces, `zzz`, `antenna`. |
| Moods           | `src/story/pak/moods.ts`            | Time-based, never scrubbed: gaze (pointer), sleep (408), startled (reconnect), dizzy (429), wink (external link). Owns only groups the timeline never touches. `bytesFlow` = the cap's LED idle loop.                          |
| Ground          | `components/layout/Ground*`         | Below the stage (`--z-ground`): paints each floor's tone (split behind the slab), the grid at bg parallax + intro zoom, pointer gravity and ping ripples. Fed by `lib/ground.ts` from `makeCamera` and the intro.              |
| Bodies          | `parts/rig.tsx`, `parts/body.tsx`   | `rig.tsx`: kinematics (torso/legs poses `poseTo`, hand shapes, idle groups). `body.tsx`: the drawing (outfits, cel shading, hands, shoes, folds). `skeleton.ts`: bone lengths.                                                 |
| Arm solver      | `src/story/lib/armSolver.ts`        | Per-frame 2-bone IK with joint limits: the timeline tweens each hand's TARGET state (`armTo`), the solver places shoulder, elbow, wrist. Routes hands round the desk edge.                                                     |
| Pacing          | `lib/scrollMap.ts`, `StorySpacer`   | No pinning: sections + 24 vh gaps in normal flow; story time is mapped onto the real section positions (knots re-measured on every ScrollTrigger refresh).                                                                     |
| Glide           | `src/story/lib/glide.ts`            | `story.glide` ease (trapezoid speed: 22% ramps, constant glide, peak 1.28× the average) for trips, camera and flights.                                                                                                         |
| Idle driver     | `src/story/lib/idle.ts`             | One ticker: `value = gate(progress) × amp × wave(time)` on dedicated idle groups.                                                                                                                                              |
| Flights         | `lib/flight.ts`, `lib/wire.ts`      | Zip: `fly()` along `swerveCurve()` with banking. Shock: `routedPath()` wire + `surgeEase()`. Signal: `arcCurve()` (`lib/swervePath.ts`).                                                                                       |
| Parts           | `src/story/parts/`                  | `Defs`, `props`, `devices`, `satellite`, `product`, `rooms`, `neon` (NeonStroke / NeonStrip / NeonTextSign, `signPowerOn`, `neonIdles`).                                                                                       |
| Debug           | `src/story/DebugOverlay.tsx`        | `?debug`: story time, per-scene markers (landing → next landing), slider, detach, story-only, scrub + Lenis lerp sliders, scene windows. `window.__story` (knots, scrollFor, detach, journey…).                                |

## Pacing: scenes tied to content sections (STORY.md "Architecture")

- **No pinning, no extra scroll** (pass 8; the pass-7 holds are gone). The page is the content plus a
  `max(6rem, 24vh)` gap (`.story-gap`) between sections: about 9 viewport heights of scroll at 1920×1080,
  15 at 1280×800, 18 on a 375px phone.
- **Story time** stays as authored (0..1: each scene's `head.arrive` / `head.depart` and its beats).
  `lib/scrollMap.ts` maps scroll onto it piecewise-linearly, with knots measured from the DOM:

  ```
  story time:  arrive(g) ── own action ──► depart(g) ──── trip ────► arrive(g+1)
  scroll:      landing(g) ──────────────► leave(g)  ─ gap + 1 vh ─► landing(g+1)
  ```

  - `landing(g)`: the group's first section top at the viewport top (= the nav target). The last group
    keeps ≥ 0.5 vh of its own scroll.
  - `leave(g)`: the group's last section's bottom edge reaches the viewport bottom (the gap appears), but
    never less than `STORY_MIN_OWN` (40%) of the way to the next landing, so short sections keep room for
    their beats. S0 has no floor: its trip starts with the first scroll (the intro was its action).
  - So the trip (head on the line, camera pan, shock / signal) plays while the gap scrolls by and ends
    exactly as the next section lands (user decision 2026-12-01: "gap + one screen", about 1.24 vh).
  - Groups (`scene.sections`): S0 home · S1 about · S2 skills · S3 projects (+ approach) · S4 experience ·
    S5 contact + footer. One ScrollTrigger per group (markers under `?debug`); every refresh (resize,
    fonts, language reflow via a ResizeObserver in App) re-measures the knots.

- **Measured** (1920 EN): S0 0 · S1 1.24 → 2.50 · S2 3.74 → 4.15 · S3 4.78 → 6.07 · S4 7.31 → 7.68 · S5 8.24
  → 9.12 vh (landing → leave). The story plays about 3× faster per pixel than in pass 7; the worst single
  100px wheel step moves the zip / head ~50–55% vw (it was 14%), smoothed over ~0.7 s by the scrub.
- **No dead scroll**: every 0.25 vh has a scrubbed tween running, except the spec's holds (S4's relaxed
  hold, S5's final frame). S1 shows the server's progress bar while the ops person types, S2 writes its
  last code lines and prints terminal rows, S3 has the client answer once more.

### Navigation sync (STORY.md "NAVIGATION SYNC")

`lib/navigation.ts` → `navJump(y, scroll)`: `useStoryProgress` freezes the scrub, fades `#story-stage` out
(140 ms), sets the timeline ONCE to `storyTimeAt(y)` (= the scene's `arrive`: its first frame, the head
landed and the sign lit), fades back in (220 ms) while Lenis scrolls there, then releases with no catch-up
(the map gives exactly that frame at the landing). Wheel / touch / key input during the jump releases it
early (the scrub eases from there). `#hash` loads (after the intro) use the same path; reduced motion
jumps and sets at once. Checked: 30 jumps per viewport never sample a time between the two scenes.

### Smoothed scrub

`scrub: STORY_SCRUB_SMOOTHING` (seconds): each scroll input plays a short, eased run of frames toward
the new position. Lenis smooths the scroll itself (`LENIS_LERP`); the two stack, so they are tuned
together with `node scripts/shoot-story.mjs … feel` (a real 100px wheel step and a trackpad-like
swipe, the timeline sampled every frame). Pass 4, in the 1.2–1.5 band the spec asks for:

| scrub / lerp           | latency | wheel: time to 90% | wheel: largest step ÷ median | swipe: time to 90% | overshoot |
| ---------------------- | ------- | ------------------ | ---------------------------- | ------------------ | --------- |
| 1.2 / 0.10             | 25 ms   | 682 ms             | 2.3                          | 1248 ms            | 0         |
| **1.3 / 0.10 (final)** | 24 ms   | **710 ms**         | 2.3                          | 1262 ms            | 0         |
| 1.4 / 0.10             | 29 ms   | 742 ms             | 2.9                          | 1291 ms            | 0         |
| 1.3 / 0.12             | 28 ms   | 661 ms             | 3.0                          | 1224 ms            | 0         |
| 1.5 / 0.12             | 24 ms   | 719 ms             | 1.6                          | 1272 ms            | 0         |

All pairs start within 1–2 frames and never overshoot; the evenness column varies run to run. 1.3 / 0.1
is the middle of the band. The `?debug` sliders still override both (localStorage).

## Layout (STORY.md "Layout")

- **Desktop (≥ 1024px)**: the content column (`story-col`, `global.css`) ends at `--story-split` (58vw);
  section grids use container queries. The story's focal area is the remaining 40vw (mirrored in RTL).
- **Focal box**: every scene keeps its main point inside `FOCAL` (local x 580–1340, y 250–840).
  `layout.ts` maps it onto the focal area with k ≤ 1; m = −1 in RTL. Real text (SHIP, SHIPPED) is
  counter-flipped via `data-unmirror`.
- **Travelling** (head, line, shock, signal, zip) uses the whole width and crosses under the content,
  always inside `safeRange()`: the visible local range minus 4% of the viewport width (+ half the head
  for the line). Line and flight geometry depend on it, so the story rebuilds when it changes
  (debounced resize; progress is preserved by ScrollTrigger).
- **Below 1024px**: content full width, stage dimmed (`--story-opacity: 0.45`), denser panel glass,
  focal box centred and scaled to the width.
- **Header brand**: "Life of a Request" / "حياة طلب" (`ui.brand`), `text-brand` (18px on phones → 26px
  from 1280px) with a neon halo; the bar is 64px, 72px from 1024px (`--nav-height`, `layout.ts`).

### Layers and draw order

screen-fixed backdrop (base-0) → `#story-frame` → `#story-intro-zoom` → every scene's **bg** (tone wash

- room background + neon sign, parallax 0.6×) → **guide line** (behind the furniture) → every **mid** (1×) → Pak's head →
  every **near** (1×: the characters' near / right arms, in front of the head) → every **fg** (1.2×) →
  intro dark screen → every **top** (bulb, shock, signal, zip).
  Bg layers fade by camera distance, which also **blends the floor tones** softly between floors. A
  screen-fixed vignette (`--vignette`) over the stage gives the deep dark edges.

### Scene contract (`src/story/scenes/types.ts`)

```ts
{
  id, range, tone, neon,                 // tone: 0 | 1 (alternating base); neon: cyan | pink | violet | lime | amber
  layers: { Bg?, Mid, Near?, Fg?, Top? }, // LOCAL 1920×1080; data-focal main points; Near = near arms
  role: 'client' | 'ops' | 'dev',        // client ⇒ glasses while docked
  dock: { x, y, tilt? },                 // head point on the body (headAt(hip, pose)); the line passes through it
  stops?: [{ key, at }],                 // extra head points on the line, in travel order (S4 neck arc)
  depart?: string,                       // stop the head leaves from (default 'dock')
  head: { arrive?, depart? },            // ABSOLUTE progress: head at rest on this body / leaves it
  build(tl, range, { reduced, origin, safe, flightAmp, slideHead }),
  idle?(): Animation[],                  // looping tweens
  channels?(): IdleChannel[],            // idle-driver channels (arm idles, taps, scratch, tremble…)
}
```

**Adding or replacing a section = one scene file + one entry in `scenes/index.ts`.**

## Pak's head and the guiding line (journey.tsx, lib/guideLine.ts; Phase 6, 2026-12-06)

- **A new line every visit.** One seed per page load (`crypto.getRandomValues`, kept across rebuilds
  such as a resize or a language switch; `?seed=<n>` pins it for checks and screenshots) feeds
  `mulberry32`. `?debug` exposes it as `__story.journey.geo.seed` (and `attempt`, `floors`).
- **It only flows down**, like water: each gap between bodies is traced as a river meander (a
  "sine-generated" curve): the heading swings to either side of straight down in half-waves,
  θ(s) = down ± ω·sin(πs/L), with ω < 90°, so it can never climb, and the turn rate ω·π/L is capped
  (radius ≥ 92 units) by construction. A gap gets 2 to 4 bends with their own side, swing and length;
  the lengths are solved (one scale per side, a 2 × 2 linear solve) so the meander lands exactly on
  the next neck point. It passes straight down through every single-stop body, starts at the first
  body and **ends at the last body** (no tail). The points are resampled evenly (~22 units) and joined
  with centripetal Catmull-Rom; the two ends get phantom points on the meander's own circle.
- **Validation**: per floor, the bend count or opening side differs from the floor above, and the
  run must stay inside the safe margins (up to 60 tries; then the run that strays least). The whole
  line is then checked (turn < 8.5° per 10 units, never climbing outside a neck arc) and re-rolled
  (seed + attempt) until it passes. Measured over 300 seeds at 1920 and 1280: every seed passes on
  its first attempt, worst turn 8.1°. On a phone the safe range is ~650 units wide and the S4 neck
  arc itself touches its edge, so the margins are best effort there (as the old line was); turns
  and the downward flow still hold.
- **The S4 neck arc** (relief … slam) is the one place the line runs sideways and moves a few units
  up and down: it turns into the arc along the arc's own first direction (a circular turn, R 110, and
  a 70-unit run), follows the stops, and turns back down the same way. `geo.arcs` holds the vertical
  ranges where a rise is allowed.
- **Going down, Pak rides the line.** Each trip tween drives a proxy `{ r }` (GLIDE ease) from the
  depart stop to the next dock; the head is placed by `place(trip, r)` (MotionPathPlugin
  `getPositionOnPath` on the line). Tilt leans into the slope (`bankFor`: continuous, level on a
  horizontal or vertical run, at most ±12°), blended from / to each body's own tilt.
- **Going up, he flies.** Per trip a free path (`flightCurve`, seeded per visit and trip, never drawn)
  is traced from the lower body pointing up: 2–3 wide swoops, a full lazy loop (R 90) slotted in at a
  swoop's end about one flight in three, then over the top of the target (a half-circle hook, R 95:
  the overshoot) and down onto its neck point. Same proxy `r`; banking up to ±25°; the turn (yaw)
  faces where he is heading; the flying face (`fly`, `flyBytes`) shows while he is in the air.
- **Direction is time-based**: `startFlight` (a gsap ticker) watches which way story time moves
  (a small dead-band ignores jitter) and eases `w` (0 riding, 1 flying) over 0.35 s; the head is
  `lerp(line(r), flight(r), smoothstep(w))` and is re-placed while `w` moves, so switching direction
  mid-trip glides from one path to the other (measured: ≤ 23 units per 60 fps frame, the same as
  plain riding). Both paths share their end points, so a docked head is on its neck point whatever
  `w` is, and nav jumps still land on the scene's first frame.
- **The travelled line stays lit** up to the furthest point reached this visit (`furthest`), so flying
  up never un-draws it.
- **Travel timing**: from the departure stop (`depart`) to the next dock (`arrive`) with
  `story.glide`: it accelerates off, glides, then decelerates and **stops exactly on the head point**.
  The camera pans down in the same window.
- **Land / depart** only use the inner `squash` / `tilt` groups (landing squash + settle bounce;
  anticipation dip), so the root never leaves the line. Glasses pop in and out with the client role.
- **In-scene moves** (S4 leans): `ctx.slideHead(from, to, at, dur, ease)` slides the head along the
  line between stops on the neck arc, with the same timing and ease as the torso lean.
- **Velocity squash**: an inner `speed` group, ticker-driven from the head's measured speed (the
  legacy "fast" mood). It is not a scrubbed property.
- **Style** (pass 7): a white-hot neon tube. Dashed `tube-cyan` = ahead; travelled = a near-white core
  (`tube-cyan`) inside a faint cyan halo and a wider, fainter hot-pink one (3 dash-offset strokes).

## Travelling objects (STORY.md "Travelling objects")

Each has its own motion; none follows the guiding line. All three are scrubbed and replay exactly.

### The shock (S0): through wires (`lib/wire.ts`, `scenes/s0-idea.tsx`)

- **Wires are scenery** (drawn from the start, behind the desk top): wire A (data, cyan-tinted) leaves
  the back of the client's monitor, runs down beside the rear desk leg (2 clips), through a floor
  grommet and a channel in the slab, along the bottom of the slab (1 clip) and **up** into the
  satellite's tether port. Wire B (power) runs parallel to it down the leg, then into a power strip.
  `routedPath(points, 14)`: straight runs, circular corners r = 14; it returns the corner fractions.
- **The satellite stays in the slab gap** under the client's floor: the camera is already panning down
  when the shock arrives (0.100) and the signal leaves (0.108), so a higher satellite would be off screen.
  Hence the route: down through the floor, then up into the satellite.
- **The shock**: a hot white core + electric-cyan glow + a short streak (`autoRotate` along the wire) and 3
  crackle sets flickering on an idle loop. It moves with `motionPath` on wire A, eased by
  `surgeEase(19)`: a seeded, monotonic speed profile with 3 stutters and 3 bursts.
- **Arcs**: at every corner, clip and the grommet (7 points), a burst of jagged arcs pops exactly when the
  head passes (`surgeEase().inverse(f)`), then fades.
- **Wake**: 3 dash windows (260 / 120 / 40 units, faint → hot) on wire A trail the head
  (`stroke-dashoffset` from the tween's `onUpdate`), so the wire lights up behind it and fades back to dark.
- On arrival (0.100): the satellite powers up (panel glint, green light, dish glow; `satellitePowerUp`).

### The signal (S1): one curved arc

- `arcCurve(dish, server top, { bulge: 0.75 × flightAmp, side: −1 })`: one cubic whose two control
  points are pushed toward the content side, clamped inside `safeRange()`. It turns one way only
  (checked: `signalOneArc`).
- The pulse follows it with `story.glide` (0.108–0.170). 12 **radio-wave rings** (3 concentric arcs
  facing the travel direction) spawn at the pulse's position, grow 0.3 → 2.4× and fade.
- A faint **dotted arc** is shown through a mask of 3 dash windows round the pulse: 140 units behind
  (50%), 200 ahead (100%), the next 120 (40%), so it appears just ahead and fades behind.

### The zip (S4 → S5): the only swerve

A paper-plane glide (`fly()` + `swerveCurve`):

- It launches sideways toward the wide (content) side and glides out to a seeded reach (≤ ~40% of
  the viewport width). It banks round a half-circle turn, glides back across, and so on.
- It uses an odd number of broad turns (3), so it always launches into open space and its last turn
  brings it back onto the target.
- Turn radius = drop ÷ 6 (≥ 78 units, max turn ≤ 8.5° per 10 units). Everything is clamped inside
  `safeRange()`.
- Easing is `story.glide` (see Pacing). Banking = turn rate × 0.6, clamped to ±25°.
- Fixed seeds: zip 37, shock surge 19. The swerve path is never rendered.

## Props and equipment (STORY.md "Props and equipment detail")

Same cel-shaded style as the bodies (base, navy shadow strip, highlight edge, contact AO), tokens only
(`--color-story-{foil*, cell*, case*, metal, pcb, wire*, rgb-*, product-*}`).

- **Monitor** (`devices.tsx`): slim bezel + chin + power LED, neck + oval base, a cable from the back,
  two glare bands, and the screen's light on the wall and a lit strip on the desk (`${id}-light`).
  Screen = `screenSize(w, h)` (w − 14 × h − 16). Dev desk: MAIN 230×150 at cx 985 (screen 216×134, the
  same as the client's) and SECONDARY 184×124 at cx 1166, `angled` (a slight perspective), behind it.
  **Pass 7 desk order** (STORY.md): PC 800–888 | 16 | MAIN 904–1134 (cx 1019) | 28 | SECONDARY 1162–1338
  (176×120, cx 1250); desk 790–1345. The PC stands at the back-left corner, so the keyboard and the near
  arm pass in front of its lower part. Checked: `devicesClear` (gaps ≥ 12 units between the bezels,
  stands and the PC shell, `[data-device]`, S2–S4, EN + AR).
  Content: S2 editor (tabs, gutter, syntax colours, caret) + terminal; S3 meeting + wireframe; S4 editor
  / build → finished product.
- **PC tower** (`PcTower`, 88×200, x 800): white shell with vents, front mesh and LED; a glass panel
  showing the motherboard (VRMs, slots), a tower cooler + fan, 4 RGB RAM sticks, a GPU with 2 fans,
  2 front + 1 rear fans, a PSU shroud, braided cables. Idle (`pcIdle`): the fans spin, the RGB spill
  cross-fades purple → cyan → blue.
- **Keyboard + mouse** (`GamingKeyboard`, `GamingMouse`): a tilted top-down plate with 4 rows of
  keycaps; per-key RGB = a two-cycle rainbow under the caps (and faintly on them), slid by one cycle on
  an idle loop (`keyboardIdle`): a rainbow wave. A gaming mouse with an RGB strip on a pad. The client
  has the same keyboard with RGB off. S4 slides the keyboard right (cx 1062) so the SHIP word keeps its
  place within the arm's reach.
- **Satellite** (`satellite.tsx`): gold-foil body (facets, crinkles), two solar wings with a cell grid on
  struts, a dish facing down toward the server room, a feed horn and a whip antenna, a status light
  and a tether port. Idle: ±2.2° drift round the port (the wire's end stays put).
- **Meeting gear (S3)**: an over-ear **headset** on Pak (PakHead `headset` group; scene `gear:
'headset'` makes the journey pop it in on landing and out on departure, like the client's glasses)
  and a **desk mic** (`DeskMic`): clamp, boom with a spring, a mic in a shock mount pointing at the
  mouth, a pop filter.

## The finished product (STORY.md "The finished product", `parts/product.tsx`)

- ONE component, `<FinishedProduct w h uid>`, drawn in a fixed 216×134 design box and scaled into any
  screen: navbar (logo, links, CTA pill), hero (eyebrow, 2 headline lines, body lines, a gradient button
  - a ghost button, an illustrated sunset image), 3 cards (gradient image + icon, title, text lines).
    No real words (text lines), so nothing needs mirroring.
- `<ProductWireframe>` = the same layout grid in grey outlines (S3, secondary monitor).
- **S4**: on the release both monitors switch to `FinishedProduct`; a "SHIPPED" check badge (`#s4-badge`,
  an overlay) pops on the main monitor and its light brightens.
- **S5**: when the zip lands the product opens out of the centre of the client's screen (0.15 → 1).
- Checked: the S4 and S5 product markup is identical (uid stripped) and the two crops differ by ≤ 2% of
  pixels (only the rooms' light over the glass differs); `product-side-by-side.png`.

## Colour system (STORY.md "Color system: monochrome base, neon city")

Tokens: `src/styles/theme.css` only. The per-scene colour themes are gone.

- **Site (themed)**: `base-0/1` (black #0A0A0C / grey #1A1A1E; light: sugar white #FAF8F5 / darker grey
  #DCDCE0), `surface-0/1` (panel glass per tone; `[data-tone]` on each section sets `--panel-bg`),
  `fg*` (plain text), `neon` / `warm` / `good` / `bad` (accents, text-safe), `edge*`. Light values live in
  `:root[data-theme='light']`. Contrast: `node scripts/contrast.mjs` (all ≥ 4.5:1 on both tones).
- **Neon**: `halo-*` = the palette colours (halo tints only), `core-*` = white-hot cores, `deep-*` = the
  deeper outline for light backgrounds, `tube-*` = core in dark / deep in light. Site glows: `--glow-text`,
  `--glow-cyan`, `--glow-card(-hover)` (headings, links, buttons, card borders, the header edge).
- **Story**: the floors' tones (S0 0, S1 1, S2 0, …) are painted by the GROUND below the stage since pass 9
  (`ToneWash` is an empty marker kept for the checks), split behind each opaque slab. The art palette (`night-*`,
  `ink`, `cyan`, story-* clothing and props) is fixed in both themes so screens stay dark UI; room
  surfaces (walls, floors, slabs, desks, chairs, shelves, frames) use the themed `env-*` tokens.
- **Neon city** (`parts/neon.tsx`): `NeonStroke` = bloom + halo + core, no filters. Per floor:

  | S   | Tone | Neon (rim, room glow, lamp) | Sign (STORY.md "Neon signs")        | Strip                                    |
  | --- | ---- | --------------------------- | ----------------------------------- | ---------------------------------------- |
  | 0   | 0    | cyan                        | `IDEA` + bulb, amber                | pink ceiling                             |
  | 1   | 1    | lime                        | `REQUEST / RECEIVED` + signal, lime | cyan ceiling (flickers)                  |
  | 2   | 0    | violet                      | `BUILDING...` + `</>`, violet       | cyan under the desk                      |
  | 3   | 1    | pink                        | `ON AIR` studio box, pink           | violet shelf                             |
  | 4   | 0    | amber                       | `SHIP IT`, amber                    | cyan floor (no red neon: SHIP stays red) |
  | 5   | 1    | cyan                        | `DELIVERED` + check, cyan           | pink ceiling (flickers)                  |

  Monitors get a neon bezel edge.

- **Signs** (`NeonTextSign`, pass 8): wall-mounted (2 brackets, a dark backplate, a cable down the wall),
  in the focal area (`data-focal`), English in both locales (counter-mirrored in RTL). The unlit glass
  tubes are always drawn; the light (`${id}-sign-lit`) powers on with two blinks then steady over
  `SIGN_POWER_ON` story time ENDING at the scene's `arrive` (so a nav landing shows it lit); S0's powers on
  in the intro. Positions (local): S0 (1180, 300), S1 (1150, 290), S2 / S4 (1090, 360), S3 (1000, 262), S5
  (1160, 392).
- **Tailwind**: neon classes composed at runtime (`stroke-halo-${neon}`, `fill-tube-${neon}`) are generated
  by `@source inline(...)` in `global.css` (pass 7 only got the ones that appeared literally).

- **Flicker** (`neonIdles`, idle, seeded per light via `data-flicker`): every 6–15 s a double blink (2 dips
  in ~260 ms) or a dim-and-recover; ≤ 2 flashes in any second; only 4 lights: ONE letter on the S2 and S4
  signs (`data-flicker-target`) and the S1 / S5 ceiling strips; none under reduced motion.
- **Scrollbar** (`global.css`, tokens `--sb-*`): a white-hot thumb (near-white core, faint cyan halo) on the
  base-0 track (dark) / white with a deep-cyan outline on base-1 (light); brighter on hover and drag.
  `::-webkit-scrollbar` for Chrome / Edge / Safari, `scrollbar-color` only where that pseudo-element is
  unsupported (Firefox; Chrome would otherwise ignore the webkit styles); fine pointers only. The native
  scrollbar drives the page and Lenis follows; pressing it draws no cursor ink.
- **Light theme toggle**: `state/theme.ts` + the header button (`data-theme-toggle`); `index.html` applies
  the saved theme before first paint.
- **Cursor ink**: electric cyan (`halo-cyan`; `deep-cyan` on light). Drawing only since pass 9 (the moving trail
  is gone); the canvas is `canvas[data-ink]`.
- **Sign face** (pass 9): `SignText` uses Tilt Neon (letters drawn as tubes, weight 400) instead of the display
  face; the text is never baked (`data-unmirror`).

## Bodies and arms (`parts/rig.tsx`, `parts/body.tsx`, `parts/rooms.tsx`, `lib/armSolver.ts`, `lib/idle.ts`)

### The full body rig (Phase 4, 2026-12-06; STORY.md "FULL BODY RIG")

One connected skeleton: pelvis (`root`) > **lower spine** (`torso`, rotates `lean × 0.4` at the hip:
stomach, waist, hips of the clothes) > mid-spine `RIG.spine.mid` > **upper spine** (`chest`, rotates
`lean × 0.6`: chest, shoulder line, collar, neck stub, breathing, far arm) > neck; legs from the hip
joints; arms from the shoulders on the upper spine. A pose keeps ONE `lean` (`spineRotations` splits
it), so scenes are unchanged. The kinematics follow the chain: `upperPoint` / `toUpper` (`rig.tsx`)
for the neck, the head point, the shoulders and the arm IK, and the arm solver reads torso + chest. The
torso is drawn twice from the same paths, clipped at the waist (the upper part overlaps the cut by 18,
so no seam opens at any lean); front waist creases (`-waist-fold`) deepen with the lean. The near arm
has the twin chain `root-n > torso-near > chest-near`.

### Body and clothing detail (pass 5, `parts/body.tsx`)

Every part is drawn in its own bone frame (bone along +y), so clothes follow the joints.

- **Silhouette**: one shaped torso path (chest, waist taper, hips). Shoulder caps, elbow and knee discs in
  the clothing colour bridge each joint at any angle; the limbs taper.
- **Cel shading**: base + a navy shadow strip (`fill-story-shadow`) on the back edge of every part (the
  rooms' key lights are in front of the characters), soft AO (`#story-shadow`) under the chin, at sleeve
  and shorts hems and at the lap, and a rim light on the back edge in the scene's neon
  (`--story-rim`, set per scene layer by `StoryStage`). The far limbs get an extra navy overlay.
- **Folds follow the pose**: `${rig}-arm{N,F}-fold` / `-leg{N,F}-fold` crease groups; the arm solver's
  per-frame pass sets their opacity from the elbow flexion (30° → 120°) and the knee bend (25° → 95°).
- **Hands**: four fingers + thumb (side view: the back fingers darker), knuckle crease, wrist joint disc.
  Shapes: rest, open, point, fist, thumb, claw, interlace. **Thumbs up**: a closed fist with the curled
  fingers stacked forward and the thumb along the hand's axis (+y); with the S5 forearm vertical it
  points straight up (checked: ≤ 12°).
- **Outfits** (`Skin`):
  - `client`: shirt with collar, placket + 5 buttons, chest pocket, button cuffs; tie knot, blade, tip;
    belt + buckle; trousers with crease, pocket, knee folds, hem break; leather shoes.
  - `ops`: ribbed sweater (collar, cuffs, hem); jeans (waistband, rivet, belt loop, seams); sneakers.
  - `dev` (S2, S4), **black on black**: black tee with ribbed crew neck, shoulder / side seams, hem
    double stitch, lap folds and a charcoal front sheen; black shorts with waistband, drawstring and hem
    bands; charcoal ankle socks; black sneakers.
  - `devMeeting` (S3): suit jacket with notch lapels, 2 buttons, welt pocket and sleeves showing the white
    shirt cuff; shirt V + tie; **red shorts with pink hearts** (`#story-hearts` pattern), bare legs,
    black socks.
  - Tokens: `--color-story-{black, charcoal, charcoal-hi, suit, suit-hi, shirt-white, heart-red,
heart-pink, jeans, jeans-hi, leather, sole-light, skin-hi, shadow}`.

### Depth order (STORY.md "Arms and limbs")

The near arm (N) is the right / front arm, the far arm (F) the left / back arm (RTL mirrors the frame, so
the order flips with it). `Rig` draws everything except the near arm; `<RigNear>` draws the near arm in
the scene's **`Near` layer, above Pak's head**, inside a twin chain `root-n > torso-near > chest-near`
(poseTo, setPose and the root idle drive both twins). The far arm stays inside the chest group, behind
the torso and the head. Head-touching targets keep the near forearm off the face: S2 (Phase 4, STORY.md)
has the **near** (right) hand on top of the head (`headTop`, in front of it, fingers back over the cap)
with the small scratch, and the **far** (left) hand typing; S4's near hand sits high on the back of the
skull, so its forearm crosses the header, not the eyes.

- Every joint is `translate > idle group (-i, ticker) > pose group`. The timeline poses only the root,
  torso and legs (`poseTo`, `setPose`); **arm joints are written only by the arm solver**.
- **Arm rig** (STORY.md "Arms and limbs"):

  ```
  shoulder S (on the torso; follows lean, root tilt and breathing)
    └ upper arm 92        shoulder −185° … +55°   (0 = hanging; − = forward / up)
        └ forearm 82      elbow flexion 0° … 145°, one way (elbow → wrist pivot; capsule drawn 84)
            └ hand        wrist ±70° relative to the forearm
  ```

  - The timeline tweens each arm's **target state** `{ from, to, t, lift }` with `armTo()` (soft
    `sine.inOut`; the SHIP press uses `power2.inOut`). A per-frame ticker resolves the targets, blends them
    (the wrist orientation trails the position), solves 2-bone IK (law of cosines, the natural elbow
    side) and clamps the joints. Out-of-reach targets clamp to full reach: bones never stretch.
  - Targets are scene points (keys, desk, laptop keys, the SHIP word, thighs) or head-relative points
    computed from the BODY's current head point (chin, side / back of the head), so hands stay on the
    head while the body leans and stay there after the head has left.
  - **Desk clearance**: `registerArms(…, desk)`. When a straight hand path would pass through the
    desk slab (lap ↔ desk), the hand curves through a point just in front of and above the front edge.
  - The pose is a pure function of the scrubbed state and the body pose: it rewinds exactly.
  - `window.__story.arms()` / `solveArms()` expose the solver to the checks.

- Hand shapes are switched with `handTo` (timeline sets): rest, open, point, fist, thumb, claw,
  interlace.
- **Gestures (one small one per character)**: S0 hand off the chin, index slightly raised as the bulb
  lights, then onto the desk (intro); S1 typing on the laptop, a small lift at "!" then typing again;
  S2 the near hand on the keys, the far hand on the side of the head, behind it (scratch); S3 the hand slides toward the
  mockup and turns palm-up, then back; S4 reach / press / release / hands behind the head; S5 a small
  thumbs up at chest height.
- Idle channels (hand / finger groups only, so contact holds): S1 typing taps, S2 scratch + taps,
  breathing on every body (shoulders re-solved).

## Section 4: SHIP (pass 8: the press is plain)

- 3D letters: 6 darker extrusion copies + a bright face that **sinks** into the depth on the press, and a
  **steady** red neon glow (a bloom + a red halo stroke round the letters, `#s4-ship-glow`). No idle pulse.
- **Reach** 0.642: lean in a little (head slides to `tension`), the near hand lifts a short way above the
  word (`hover`, elbow bent), focused / determined face.
- **Press** 0.660–0.665 (`power2.inOut`): the hand goes down onto the word (head → `slam`); the faces sink
  (`y: SINK`), the letters squish to `scaleY 0.8, scaleX 1.08` and the SHIP light dims to 0.2. That is all.
- **Release** 0.668: the hand lifts off and rests; the letters ease back (`sine.out`, no bounce); the light
  stays dim; both monitors switch to the finished product, the main one's light brightens and the SHIPPED
  badge comes on (`power2.out`); the zip glides off (0.672 → 0.858).
- **Relief** 0.686, **the last beat**: relieved eyes + soft smile, an exhale, then a slow deep recline
  (0.700–0.735: torso −31°, chair −7°, legs stretched; the head slides along the neck arc to `relief`)
  while both hands rise and settle behind the back of the head, fingers interlaced.
- **Hold** 0.735–0.772 on the relieved face. Then the head departs from `relief`; the body keeps the pose.
- **Deleted** (STORY.md PERFORMANCE): confetti, sparks, the two shockwave rings, the white flash, speed
  lines, the puff, the tension crackle, the spotlight, the camera punch-in and desk shake, the heartbeat
  (scrubbed + idle), the jelly ripple and elastic wave, the windup and the finger tremble, plus their
  seeds, tokens (`--spot-*`) and idle waves (`tremble`, `beat`, `flicker`).

## Determinism (why scrubbing backwards is exact)

- Master timeline defaults `immediateRender: false`, `lazy: false`; every initial state (rig poses, hand
  shapes, head on the line's own parameterisation) is set before building; each property's tweens are
  sequential; `invalidateOnRefresh: false`.
- The scrub smoothing only eases how fast the timeline reaches a progress; the frame AT a progress is
  identical in both directions (the check script asserts it, bursts included).
- The layout frame is separate and not animated. Idle channels only touch dedicated idle groups.
- Two deliberate, spec'd exceptions (STORY.md "Pak's head and the guiding line"): going up, Pak flies
  instead of riding (`w`, time-based, see above), and the travelled glow keeps the furthest point
  reached. With story time moving one way the frame at a progress is still exact; the checks detach
  the timeline, so `w` stays 0 there.

### Deliberate exceptions to "transforms and opacity only"

The travelled line uses `stroke-dashoffset`. The head tilt and flight bank are set from scrubbed
tweens' `onUpdate`. (The camera itself is a CSS `transform` / `opacity` per band: see Performance.)

### Reduced motion

There is no intro, no idles and no Lenis, and the timeline holds **instant key frames** per section:

- S1: "!" + the hand on the laptop keys.
- S2: one hand on the keys, the other on the side of the head.
- S3: palm-up + both clouds.
- S4: relief pose + "SHIPPED", the SHIP light dimmed.
- S5: page + happy + thumbs up.

## Performance (STORY.md "Performance budget")

Measured with `node scripts/perf-trace.mjs [base] [outDir] [trace|ablate|bugs|still]` (Chrome traces
of a full wheel scroll + nav clicks at `RATES=1,4,6` CPU throttling; `DIST=<build with --sourcemap>`
maps JS time to source files).

| Rule                | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Composited camera   | `StoryStage.tsx` stacks one SVG per **band** (`[data-band]`, its parallax factor): base (defs + backdrop), bg × scene (0.6×), guide line, mid × scene, head, near × scene, fg (1.2×), intro dark (fixed), top. Each band repeats the layout frame (`[data-story-frame]`; `#story-frame` is the head band's) and the intro zoom (`[data-intro-zoom]`). The camera (`journey.tsx makeCamera`) writes ONE CSS `translate3d` per band (world units × parallax × the frame's px per unit, snapped to device pixels) and the bg bands' tone fade as CSS `opacity`. Scene layers keep a static `origin × k` offset. Panning repaints nothing; per-scene bands keep a moving character from repainting other scenes.                                                                                                                                                                                                                   |
| Active ± 1 rendered | `lib/sceneWindow.ts`: the camera sets the floor; every `[data-scene]` element (layer groups, per-scene bands) outside active ± 1 gets `display: none`. Arms (`armSolver` filter), idle channels (`idle.ts isLive`) and idle loops (`idleClock.ts`) of hidden scenes are skipped / paused. The timeline still owns every tween, so scrubbing and nav jumps are unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Idle loops          | `lib/idleClock.ts`: every scene's looping tweens (and the neon flickers inside its layers) sit in one paused timeline per scene, advanced from one ticker: hidden scenes are not advanced; MEDIUM / LOW advance at 30 Hz (`IDLE_INTERVAL`); LOW pauses every loop except the breathing (`data: 'breathe'`), rewound to its rest state.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| No needless writes  | `armSolver.ts` re-solves an arm only when its inputs change (state, root, lean, breath), writes through cached `quickSetter`s, caches its body / knee elements. `idle.ts` writes a channel only when its value changes (a gated-off channel is written once). `journeyIdle` caches the head element.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Static art → images | `npm run bake` (`scripts/bake-story.mjs`, against a served build) records everything that changes during a full playthrough, then renders every run of never-changing siblings (≥ 4 nodes, not too sparse; never defs / referenced ids / `data-unmirror` / `data-flicker`) to WebP per theme at 2× (HIGH) and 1×: `public/story/baked/` + `src/story/baked/manifest.json`. `lib/baked.ts` puts one `<image>` in each run's place (same parent: paint order and moving ancestors still apply), only if the run's markup still hashes the same, and only once the image has decoded (the live SVG stays up until then and across theme / tier switches). Images load for active − 1 … active + 2. `?nobake` = all live; `?bake` = all live and every scene rendered (the bake run and the geometry checks). **Re-run `npm run bake` after any change to scene art** (stale runs simply stay live SVG; `?debug` shows the count). |
| Quality tiers       | `src/lib/quality.ts`: start tier from hints (cores, memory, screen pixels, coarse pointer); a frame-rate monitor (start-up + while scrolling) drops one tier after 2 s under 50 fps, never back up. `<html data-tier>`. HIGH: glass `backdrop-filter`, all loops, 2× art. MEDIUM: solid panels (no `backdrop-filter`), loops at 30 Hz, no neon bloom stroke (`.neon-bloom`), 1× art. LOW: also only breathing, fainter halo, no grain, cursor canvas at DPR 1, Lenis lerp ≥ 0.16, frame-based nav fade (≥ 4 frames each way). `?debug`: live FPS, tier, override (persisted for `?debug` visits).                                                                                                                                                                                                                                                                                                                              |
| CSS                 | Grain = one static tile (`src/assets/grain.webp`, `node scripts/grain.mjs`), plain alpha, no blend mode. `--glow-text` ≤ 2 layers. No `box-shadow` / `width` transitions (panel hover swaps instantly; the nav underline scales). The latency counter is a fixed-size `contain: strict` box (its text changes every scroll frame).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Scroll reads        | `currentScroll()` (smoothScroll.ts): Lenis' value while Lenis drives the page (reading `window.scrollY` forces a layout). The scroll spy caches section offsets (re-read on resize / refresh). Lenis runs before GSAP renders each frame (prioritized ticker listener).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Loading             | The story (`StoryRoot.tsx`: stage, provider, debug overlay) is a lazy chunk; the boot loader waits for it (`lib/storyReady.ts`, 8 s safety). Scene JS stays one chunk (the master timeline needs every scene); the per-scene weight is the baked images, loaded around the camera.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Resize              | Rebuild only when the safe range moves by more than 12 local units; the stage is hidden across a rebuild and faded back in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**What remains costly** (6× throttling): every frame in which something in a band changes re-runs
Chrome's SVG layout for the changed subtree (a rotated joint invalidates every path under it), and
re-runs paint + layerize for the document. Characters are the bulk of the live SVG. The LOW tier
and the render window bound it; a further big step would need characters drawn differently (e.g.
per-limb images), which changes the art pipeline.

## Verifying

`npm run build && npx vite preview --port 4173`, then
`node scripts/shoot-story.mjs [base] [outDir] [all|shots|checks|line|pacing|feel]`:

- **shots**:
  - the intro (chin in the flicker, "aha", hand to the desk);
  - the STORY.md key frames (scroll-driven, waiting for the scrub to settle) at 1920 EN (+ story-only),
    1280 EN, 1280 AR and 1920 AR;
  - 16 arm / SHIP close-ups at 2× (S0 desk + relaxed; S1 typing, pause, typing; S2 keys + head; S3
    rest + palm; S4 reach, press (dimmed), release, relief start, relief, final hold,
    after the head left; S5 thumbs up);
  - mobile and reduced motion;
  - the focal-coverage check.
- **checks** (1280/1920 × EN/AR; `CHECK_TAGS=en-1920` to run one):
  - the head on the line (< 2 units) and stopped exactly on every stop; one head;
  - line + flights smooth (< 9° per 10 units) and, with the head, inside the 4% margins;
  - the line never climbs outside a neck arc, and runs from the first body to the last (< 1 unit);
  - identical replay, forward / backward / jumps, of the head, flights, letters, the SHIP glow, signs, code lines,
    and screens; tone order; devices clear;
  - **arms**, every 0.001 of progress: bone lengths 92 / 82 from the joints' screen positions
    (< 0.5), elbow 0–145°, shoulder and wrist limits, hands on contact targets (< 2 units), no arm
    segment through a desk slab.
- **line** (also part of `checks`), at 1920: five fresh reloads give five different lines, every one
  smooth, flowing down and inside the margins; then a direction switch mid-trip (scrolling, no
  timeline jumps): riding on the line, flying off it going up (> 20 units), back on it going down,
  and no frame moving the head more than 90 units (normalised to 60 fps).
- **pacing** (also part of `checks`), at 1920, 1280 and 375: scroll per section and per trip / flight
  through the section map, and the worst horizontal move per 100px wheel step (reported).
- **checks (pass 5)**: `armLayers` (every `-armN-u` painted after `#pak`, every `-armF-u` before it) and
  `thumbsUp` (S5, 0.882–1.0: thumb ≤ 12° and forearm ≤ 20° from vertical on screen).
- **bodies**: full-body 2× close-ups of every character (`body-*.png`).
- **site** (`node scripts/shoot-site.mjs [base] [outDir]`, not the story): reload → top + intro; `#hash`
  → intro, then a smooth scroll; reduced-motion jump; favicon, manifest and site name (EN + AR); the
  cursor ink sequence (trail timing, a face drawn on empty space surviving a 300px scroll, fading, rules).
- **checks (pass 7)**: `toneOrder` (the dominant floor at each section centre is s0…s5, its tone
  alternates 0/1 and paints base-0/base-1) and `devicesClear`. `THEME=light` shoots the light theme.
- **pass 8** (`node scripts/check-pass8.mjs [base] [outDir] [all|map|dead|nav|signs|flicker|theme|scrollbar|perf|fullpage]`):
  map (no pinning / extra scroll, knots vs the DOM, manual landing = first frame, previous section gone;
  1920/1280/375 × EN/AR), dead scroll, nav sync (30 jumps × 1920 EN / AR / 375, nav vs manual landing
  pixels, `#hash` loads), signs (text, lit, on the story side, power-on), flicker, theme, scrollbar
  (run alone: headless Chrome hides scrollbars otherwise), perf (no burst code in the build, frame times
  through S4), full-page + journey screenshots in both themes.
- **checks (pass 6)**: `shockOnWire` (the shock within 1 unit of wire A at every 0.0005 of 0.040–0.100;
  the shock is exempt from `smoothFlights`, its wire has deliberate r = 14 corners), `signalOneArc`
  (the signal path never changes turning direction); the replay sample includes the wire wake, an arc,
  the satellite glint, a signal ring, the dotted lead, the SHIPPED badge and the S5 product.
- **props** (`… props`, also part of `shots`): 2× close-ups `prop-*.png` (wires idle, shock on a run and
  at a corner, satellite waiting / powered, signal arc early / late, dev monitors, PC glass panel, RGB
  keyboard + mouse, headset + mic, meeting monitors, shipped monitors, the client's product) and the
  finished-product side-by-side check.
- **feel**: the wheel/swipe measurement above (`FEEL_PAIRS="1.3:0.1,1.5:0.12"` to choose the pairs).

## Section timing (story time)

Story time is mapped onto the real section positions (see Pacing); these are the authored times.

| Section       | Range     | Head arrives | Beats (arms in italics)                                                                                                                         | Head departs |
| ------------- | --------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 0 The idea    | 0.00–0.12 | at load      | intro: _chin → "aha" (index up) → desk_; _hands to the thighs_ 0.037; shock 0.040–0.100 via the wires, sat powers up 0.100                      | 0.034        |
| 1 Received    | 0.12–0.28 | 0.155        | signal arc 0.108–0.170 + rings, ports flash; _keys_ 0.158; "!" 0.176 + _pause-lift_; nods; _typing_ + server progress 0.200–0.236; _hang_ 0.242 | 0.238        |
| 2 Development | 0.28–0.44 | 0.300        | _N keys_ 0.302, _F side of the head_ 0.305 (scratch, taps); code lines 0.312–0.388, terminal 0.33–0.38; _thighs_ 0.401                          | 0.398        |
| 3 The update  | 0.44–0.62 | 0.462        | _desk_ 0.464; big cloud 0.478; my cloud 0.505 + _palm-up_ 0.508; _desk_ 0.535; the client answers 0.541; small cloud hides 0.562                | 0.572        |
| 4 Ship it     | 0.62–0.80 | 0.632        | reach 0.642; press 0.660–0.665 (light dims); release 0.668 (zip 0.672 → 0.858); relief 0.686–0.735; hold to 0.772                               | 0.772        |
| 5 Delivered   | 0.80–1.00 | 0.836        | _desk_ 0.838; zip lands 0.858 + glow pop; happy + bounce 0.862; _thumbs up_ 0.864 (thumb shape 0.878); holds to 1.0                             | —            |

## Open points for review

- Mobile: centred and dimmed (accepted in pass 2). Story gaps are full-width breaks between panels.
- Pacing: no pinning (pass 8). The story runs ~3× faster per pixel than with holds; S4's whole SHIP
  sequence gets ~0.37 vh of scroll at 1920 (Experience is a short section).
- No `pak_head_happy.png` was provided; the smile + `^^` overlay is used (S4 relief, S5).
- S4: the keyboard slides right (cx 1062, under the main monitor) so the SHIP word stays within the arm's
  reach; with the PC first, the SHIP word now stands in front of the PC's lower part.
- S0: the satellite stays in the slab gap (camera timing), so wire A goes down through the floor and then
  UP into it, rather than up a wall.
- S5: no badge or check overlay on the client's screen (the product itself is the payoff).

## Page progress map

There is no fixed progress map any more: scroll ↔ story time comes from the real section positions
(`window.__story.knots()` under `?debug`). The sections in order are: Home → About → Skills → Projects →
Experience → Contact → Footer. (Approach is hidden for now; turning it on joins S3's group.)

## Legacy story inputs (from the Flutter site, not ported in Phase 2)

- **Narrative: "Life of an HTTP Request".** Each section is one network layer that the visitor's
  request passes through:
  browser `GET / HTTP/1.1` → network `TLS 1.3 handshake ok` → gateway `ROUTE /skills` →
  API `200 OK /projects` → logic `fn handle(req)` → database `SELECT * FROM experience` →
  response `POST /contact` → teardown `FIN`. The eyebrows are already ported as content.
- **Layer colours (legacy):** browser/network = cyan; gateway/api/logic = violet; database = amber;
  response = green. Map these onto the new palette (cyan `#3DE0FF`, amber `#FFB547`, …).
- **Request path:** a dashed S-curve through one "station" per section in a side gutter (mirrored in
  RTL). The travelled part is solid and glowing, stations fill once reached, and 3 packet dots loop
  along it. A good fit for `MotionPathPlugin`.
- **Pak, the mascot:** a small rounded "packet" with eyes and a header cap that travels the path with
  scroll (eased follow). Legacy painter: `legacy/lib/scene/pak/pak_painter.dart`.
  Moods and their triggers:
  - idle, traveling, fast (squash and stretch when scrolling quickly), encrypted (dashed shell),
    carrying (backpack)
  - lookingAt (eyes follow an empty click), dizzy (429 rate limit), sleeping with "z"s (408 idle
    timeout), startled (connection re-established), waving (external link clicked), bowing (end of
    page), lost with "?" (404)
  - The Phase 2 interaction layer already fires the matching events (badges, toasts, idle, end of
    page). Pak can subscribe to the same hooks later.
- **Background:** a radial glow tinted by the active layer colour (450ms cross-fade) and a 32px grid
  with 0.3× scroll parallax.
- **Traceroute:** on a nav click, a green glowing segment drew along the path from the current
  station to the target.
- **WIP scenes (uncommitted, in `../My_portfolio`):** `hero_desk_scene.dart` (a lightbulb glows above
  the client at a desk with a monitor; Pak's head lifts off to join the path; an electric arc runs
  from the monitor to a satellite), `server_room_scene.dart`, and `dev_desk_scene.dart`.

## Pass 9 notes (2026-12-05)

- **Ground geometry** (`lib/ground.ts`): a mid-layer point at world y Y is on screen at
  `cy + ppu · (Y − camY − FOCAL_CY)`; the walls (and the grid) pan at 0.6×. The tone split between floor i
  and i + 1 is a gradient across the opaque band `i·H + 840 … (i+1)·H + 14`, so it is never visible on
  desktop and stays soft through the 45% stage opacity below 1024px.
- **Moods vs the timeline**: the timeline drives `eyes / blink / pupils / happy / smile / talk / mouthO /
brows / relieved / glasses / headset / exclaim / squash / tilt / speed / antenna`; moods drive `jolt /
face / gaze / mood faces / zzz / antenna-m / bytes`. No group is written by both.
- **Antenna**: scrubbed follow-through on every depart (lags, springs back) and landing (keeps moving,
  settles), deterministic like every other trip tween.
- **Icons**: since Phase 2 they come from the 3D model (`npm run pak:sprites`, see "3D Pak" below).
- **Contact sheet**: `node scripts/pak-sheet.mjs [out.png] [scale]` renders every expression and mood.
- **Re-bake** after scene-art changes: `npm run bake` (done for pass 9: 271 runs, 560 files).
- **Ground cost**: lines are sampled densely only near the well (16 px steps, out to 2.45 R) or a
  ripple (9 px); the glow pass is clipped to the well's box; on LOW, scrolling releases the well (it
  pulls again 180 ms after the camera rests). The camera hands the ground its y snapped exactly like
  the bg bands (`makeCamera`), so grid and walls move in lockstep and the ground sleeps as soon as
  the walls stop (the smoothed scrub's sub-pixel tail no longer redraws it). `perf-trace.mjs ablate`
  has a `no-ground` variant (`ABLATE_ONLY=base,no-ground,no-cursor` runs a subset). At 6× CPU over
  S1 → S4 with a resting pointer: 34 fps with the grid vs 41 without before these changes, 37.5 vs
  40 after; with no pointer the grid costs nothing measurable.
- **Gaze cost**: reading the eyes' box after the frame's writes forces a style + layout pass, so the
  aim is re-measured at ~15 Hz (the eyes ease over 0.45 s anyway); off on LOW.
- **Section positions come from layout** (`lib/layoutTop.ts`, offsetTop chains) in the scroll map and
  the scroll spy, never getBoundingClientRect: the knots are first measured at the boot hand-off,
  while the intro holds the content 24px lower (`[data-intro-hide]` transform), and a transform
  triggers no re-measure, so rect-based knots stayed 24px off after the intro (found by the
  `check-pass8.mjs map` check at 1280 once a late font swap stopped refreshing them by accident). The
  intro also refreshes ScrollTrigger and the scroll store once its content transition is over (page
  range, debug markers).
- **Display face loading**: Unbounded is fetched at the boot hand-off (`lib/displayFont.ts`, called
  from `App.tsx` when the story is ready), not with the page: nothing on the first screen needs it and
  it used to compete with the first paint. `'Unbounded Fallback'` (`global.css`: local Arial / Arial
  Bold with `size-adjust` and metric overrides from `node scripts/font-fallback.mjs`) breaks the same
  lines meanwhile. Before it, the late swap re-wrapped the mobile hero name and pushed the About
  teaser down (CLS 0.098 → 0). The 404 page still imports Unbounded statically (its heading is the
  page).

## 3D Pak (Phase 2, 2026-12-06)

- **One shared model**: `src/pak3d/pakModel.ts` (generated by img2threejs from `.img2threejs/`, now
  with the glasses and headset components); layers by component id in `src/pak3d/parts.ts`. The 404
  page renders it live (accessories hidden); everywhere else Pak is pre-rendered.
- **Sprites**: `npm run pak:sprites` (`scripts/pak-sprites.mjs` → dev page `tools/pak-render.html` →
  `src/pak3d/render.ts`, orthographic so model units map exactly onto PakHead's SVG units) writes one
  image per layer (base, antenna, glasses, headset) and turn angle (−30, −15, 0, +15, +30) to
  `src/assets/pak/`, the per-angle placements of the live LED face / bytes / antenna pivot to
  `src/pak3d/sprites.json`, and the site icons (replacing `scripts/icons.mjs`). Accessories render with
  the head as a depth mask. One image per angle, not a strip atlas: an atlas clipped to a frame
  repainted the whole strip whenever the head moved.
- **PakHead**: the vector shell, cap, visor, ports and antenna are replaced by the sprite images; the
  LED face, moods and bytes stay live 2D, inside `yaw-face` / `yaw-cap` groups that get each angle's
  fit (scaleX + x). Every `pakIds` group, the footprint and the head point are unchanged. New `fly` /
  `flyBytes` groups (the flying face, for the free flight).
- **Turning** (`story/pak/sprites.ts`, `journey.tsx`): a turn is an opacity step between a layer's
  images. Docked, Pak faces the role's resting angle (client 0°, ops +15°, developer +30° toward the
  monitor); travelling, the angle follows the path's heading (stepped), pinned to the resting angles at
  both ends of a trip so scrubbing back is exact.
- **Review sheet**: `tools/pak-review.html` (`src/pak3d/review.tsx`): every angle, face, mood and accessory.
- **img2threejs gates**: the head still passes Tier 1 (IoU 0.94, scale Δ 0.03); the colour gate flags
  only the accessory parts, which the accessory-free reference cannot score (reviewed visually).
- **Tooling note**: Chrome 158 crashes headless pages on a large detached jump of the debug timeline
  (`window.__story.timeline.progress(x)`), on old and new builds alike; capture scripts scroll to the
  matching position instead (invert `__story.knots()`).
