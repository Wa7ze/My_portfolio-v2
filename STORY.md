# STORY.md: "Life of a Request"

A scroll-driven story playing in the BACKGROUND of the portfolio site.
It follows a request from idea to shipped product.
Every character is Pak: a headless body per role, and Pak's head travels between them.
The mascot Pak plays ALL characters: the client, the ops person at the server, and the developer.
Wherever this spec says "me" or "my head", it means Pak in his developer role (Pak's head on the
developer body), not a separate character.

This file is the STORY SPEC (what the story is). Implementation notes, the plumbing reference and the
legacy story inputs live in docs/STORY_DEV.md: read both before working on a scene.

## Rules
- Never run git commit or push unless I explicitly tell you to.
- Never overwrite or restructure this file. Put implementation notes in docs/STORY_DEV.md.
- Changes I ask for directly in a session that are not in this file get logged in
  docs/CHANGES_LOG.md. When I attach a new STORY.md, compare it against docs/CHANGES_LOG.md and the
  current code first, list any conflicts, and ask me before reverting anything.
- Before writing code, enter plan mode and show me the plan for the scenes.
- We refine the story one section at a time; stop for my review after each requested change.

## Layout (mandatory)
- The story flows VERTICALLY, top to bottom. Scenes are stacked down the page and the camera pans
  DOWN as the user scrolls. Never horizontal.
- Desktop: the site content sits in the LEFT column (about 55 to 60% of the width). The story's
  focal area is the RIGHT side of the viewport.
- The MAIN POINT of every scene (the character, the key object, the key action) must always be fully
  visible in the right area, never hidden under the content.
- Secondary scene elements (room walls, floor, background props, glow) may extend under the content
  panels, where they show through dimmed by the panel blur.
- Travelling (Pak's head on the guiding line, the shock, the signal, the zip) uses the WHOLE width of
  the site and does NOT avoid the content: it freely crosses under the content column.
- Nothing may go out of bounds: every travelling element and the guiding line stay fully inside the
  viewport horizontally, with a safe margin (about 4% of the viewport width) from both edges.
- RTL (Arabic): mirror the layout (content on the right, story focal area on the left).
- Mobile and tablet (below 1024px): content full width; the story plays behind it at reduced opacity,
  with focal points placed in the gaps between content blocks where possible.
- Site header: the brand text at the top left is "Life of a Request" (Arabic: "حياة طلب"), mirrored to
  the top right in RTL.

## Characters (mandatory)
- Bodies must look HUMAN, not bulky or boxy: stylized flat-illustration people with natural
  proportions. Shoulders, a torso that tapers to the waist, a short neck stub where the head lands,
  arms with elbows and hands (simple hands with a visible thumb), legs with knees, and feet/shoes.
- Bodies are built from jointed parts (upper arm, forearm, hand, thigh, shin) so poses can be animated
  at the joints, not as one rigid shape.
- Clothes define the role:
  - client = shirt, tie and trousers;
  - server person = plain casual clothes, no accessories;
  - developer at the desk (Sections 2 and 4) = BLACK ON BLACK: black t-shirt and black shorts
    (distinguished by subtle charcoal shading, seams and folds, not flat black);
  - developer in the meeting (Section 3) = a suit jacket, shirt and tie on top, but RED SHORTS WITH A
    HEART PATTERN underneath (the classic video-call joke). The shorts must be clearly visible to
    the viewer (show the legs under or beside the desk), while the camera on the meeting monitor
    would only see the suit.

## Body and clothing detail (mandatory)
The bodies must NOT look like simple shapes stacked on top of each other. They are illustrated
characters with real detail, in a clean flat-illustration style:
- Anatomy: a smooth, continuous silhouette, with limbs that flow into the torso instead of overlapping
  blocks. Shaped torso (chest, waist, hips), shoulder caps, tapering arms and legs, defined knees
  and elbows, and hands with four fingers and a thumb, knuckle hints and proper wrist joints.
- FULL BODY RIG (mandatory): every body is one connected skeleton, so NO part ever floats or sits
  disconnected (for example, a thigh hanging under the stomach attached to nothing). The hierarchy:
  - pelvis (root) > lower spine > upper spine > neck stub (where the head lands)
  - upper spine > left/right shoulder > upper arm > forearm > hand
  - pelvis > left/right hip joint > thigh > knee > shin/calf > ankle > foot
  Every body part is a distinct, shaped piece attached to its joint: NECK, SHOULDERS (rounded caps
  that cover the arm joint), CHEST, STOMACH/abdomen (a softer section between chest and hips that
  bends when leaning), HIPS/pelvis, THIGHS (starting AT the hip joints, thick at the top, tapering to
  the knee), KNEES, SHINS/CALVES (with a calf curve), ANKLES and FEET.
- Joints are covered: rounded joint caps and overlapping clothing hide every seam, so the body reads
  as one continuous figure from any pose. Thighs connect into the hips under the shorts/trousers;
  arms connect into the shoulders under the sleeves.
- Sitting poses: the thighs run forward from the hips along the chair seat, the knees bend over the
  seat edge, the shins drop to the floor, and the feet rest flat. The stomach compresses slightly and
  the chest leans with the spine.
- Proportions are consistent across all characters (same rig, different clothes).
- Shading: two-tone cel shading on every part (base plus shadow), consistent with the scene's light
  direction, soft ambient-occlusion shadows where limbs and clothes overlap, and a subtle rim light
  in neon (see the color system).
- Clothing detail: collars, plackets and buttons on shirts, cuffs, seams, pockets, belt and buckle,
  a tie knot and tie tip, a suit jacket with lapels and buttons, t-shirt hems and sleeve edges, and
  shorts with a waistband and hem. Fabric folds and wrinkles where clothes bend (elbows, waist,
  knees, the lap when sitting).
- Shoes: soles, laces or straps, and toe shape. Sitting characters' feet rest on the floor naturally.
- Clothes deform with the pose: sleeves and trouser legs follow the joints (no rigid tubes).
- Poses must read clearly in silhouette and have weight: sitting bodies sink into the chair, standing
  bodies have a slight hip shift, idle breathing on the torso.

## Arms and limbs (mandatory, all characters)
SUBTLE and HUMAN. Less is more: real people barely move their arms. No big, theatrical gestures.

Anatomy (the limbs must be respected at all times):
- Each arm is a real chain: shoulder > upper arm > elbow > forearm > wrist > hand, with FIXED bone
  lengths. Limbs never stretch, shrink, detach, float, or bend in impossible directions.
- Elbows bend only one way, within a natural range (about 0 to 145 degrees). Shoulders and wrists
  have natural rotation limits. Arms never pass through the torso, the desk or the head.
- Use 2-bone inverse kinematics: animate the HAND toward a target (keyboard, laptop, chin, the back
  of the head, the SHIP word) and let IK solve the shoulder and elbow angles. Never animate joints
  independently in ways that break the chain.
- Shoulders stay attached to the torso and move with it (breathing, leaning).
- Depth order (layering) is fixed per arm, as seen in the 2D view: the RIGHT arm is the near arm and
  is always drawn IN FRONT of the head and torso; the LEFT arm is the far arm and is always drawn
  BEHIND the head and torso. So when the right hand is raised to the head it covers part of the head,
  and when the left hand is raised it goes behind the head (only the fingers peek out where they
  would be visible). "Right" and "left" mean the right and left side of the screen; in mirrored
  (RTL) scenes the order flips with the mirror.
- The legs follow the same rule: the near leg in front of the chair and desk edge where appropriate,
  the far leg behind.
- Hands that touch something (keys, laptop, chin, head) stay in contact with it while that thing moves.

Motion:
- Small amplitudes: idle motion is a few degrees or a few pixels (a slight finger tap, a tiny shift of
  weight, a slow wrist turn). Gestures are short and modest.
- Slow, natural timing with soft eases (sine.inOut, power1/power2). No snappy back.out on limbs, including
  the SHIP press.
- Overlapping action, gently: the shoulder starts the move, the elbow follows, the hand settles last.
- At most ONE small gesture per character per scene (listed in the scene map). The rest of the time
  the arms rest naturally with only idle motion.
- When a body is waiting without a head, the arms rest in a relaxed neutral pose.

## Architecture (mandatory)
- Use the existing StoryStage (fixed full-viewport layer behind content), master timeline,
  ?debug overlay and scenes/ registry.
- Each section's tweens are added to the master timeline at its progress range
  (timeline duration normalized to 1, position = section start).
- Story motion (camera, travelling, poses) is driven by the scrubbed timeline, so scrolling backwards
  rewinds it perfectly.
- Exception 1: the intro (Section 0, part A) is its own time-based timeline on load. Scroll is locked
  with lenis.stop() during the intro and released with lenis.start(); any scroll attempt skips to
  the end of the intro.
- SMOOTHED SCRUB (mandatory): the timeline must NOT be locked 1:1 to the scroll position
  (no `scrub: true`). Use a numeric scrub (`scrub: <seconds>`) so each scroll input plays a short,
  smooth run of frames that eases toward the new scroll position: never jumpy, never sped up, never
  laggy. Tune it together with Lenis (lerp/duration) so the two smoothings
  don't stack into a delayed, floaty feel. Make the value a single constant
  (STORY_SCRUB_SMOOTHING) and add a live slider for it, plus one for the Lenis lerp, to the ?debug
  overlay so I can find the best feel myself. Report the values you settled on.
- SCENES ARE TIED TO CONTENT SECTIONS (mandatory). Each story scene belongs to one content section
  (see "Section mapping"). Scene timing is computed from the REAL positions of those sections on the
  page (one ScrollTrigger per section, recalculated on resize, font load and language switch), not
  from fixed progress numbers.
  - A scene's own action plays while its content section is on screen.
  - The TRAVEL between two scenes (the head on the line, and any flight) plays exactly within the
    scroll distance of the GAP between the two content sections: it starts as the current section
    begins to leave and ends as the next section arrives. Travel length matches the gap distance.
  - NO PINNING and no extra scroll anywhere. The user must never feel stuck scrolling through empty
    space while waiting for an animation to finish.
  - SECTION SPACING: the empty space between content sections stays as it is now (half of the
    original). While reading a section, the top of the NEXT section is visible at the bottom of the
    screen, but the PREVIOUS section is not visible at the top.
  - Keep the smoothed scrub moderate so motion glides without lagging.
- NAVIGATION SYNC (mandatory): clicking a nav link (or loading a URL with a section hash) lands on
  that section with its scene at the START of the scene (its first frame, the head already landed
  on that scene's body where applicable), never partway through. All sections are synchronized
  this way.
  - The story must not fast-forward or replay intermediate scenes while the page scrolls to the
    target: during a nav jump, set the timeline directly to the target scene's start (soft
    cross-fade of the stage is fine), then resume normal scrubbing.
  - The section's scroll landing position (including the header offset) and its scene start must be
    the same point, so manual scrolling to a section also shows the scene from its start.
- Everything stays on the scrubbed timeline, so scrolling back rewinds it and scrolling forward
  replays it.
- Idle micro-motion (breathing, blinking LEDs, screen flicker, arm idles) uses separate looping
  tweens, independent of scroll.
- Scenes are SVG components, one file per section, sharing one viewBox with
  preserveAspectRatio="xMidYMid slice". Each scene has 3 parallax groups
  (background, midground, foreground).
- Animate only transforms and opacity. Use SVG glow filters sparingly (prefer pre-blurred glow shapes).
  Target 60fps on a mid-range laptop and phone.
- Respect prefers-reduced-motion with gsap.matchMedia: show static key frames instead.
- PERFORMANCE: no particle effects, confetti, shockwaves, camera shakes or full-screen flashes
  anywhere in the story. They made the site laggy.
- Adding or replacing a section = one scene file + one entry in the scene map.

## Performance budget (mandatory, applies to every change)
The site must run smoothly on weak office PCs and mid-range phones, not just strong machines.
Visual quality scales down automatically; smoothness never does.

Targets
- Steady 60fps while scrolling on a strong PC; at least a stable 50fps with Chrome DevTools CPU
  throttling at 6x. No long tasks over 50ms during scroll. No layout shifts.

Rendering rules
- Only the ACTIVE scene and its direct neighbors are rendered. All other scenes are removed from
  rendering (display: none or unmounted), and their idle loops are PAUSED, not just hidden.
- No live blur filters on anything that moves or animates: no animated SVG feGaussianBlur, no CSS
  filter: blur/drop-shadow on animated elements. Neon glows use pre-rendered glow sprites (WebP/PNG)
  or radial gradients, and glow intensity is animated with opacity only.
- Static scene artwork (walls, floors, furniture, neon sign housings, background details) is
  pre-rendered to images at build time where possible. Only moving parts stay as live SVG.
- Animate only transform and opacity. Never animate SVG path data, filters, layout properties or
  box-shadow/text-shadow.
- backdrop-filter (glass panels) is expensive over an animated background: use it only on the high
  quality tier; lower tiers use a solid semi-transparent panel that looks the same.
- The film grain is one static tiled image, never animated.
- Text neon effects use at most 2 static shadow layers.
- Use will-change only on elements that are actually moving, and remove it afterwards.

Adaptive quality tiers
- Three tiers: HIGH, MEDIUM, LOW. Pick the starting tier from device hints (hardwareConcurrency,
  deviceMemory, screen size, reduced motion), then measure the real frame rate during the first
  seconds and while scrolling: if it stays under about 50fps for 2 seconds, drop one tier
  automatically (never bounce back up during the same visit).
- HIGH: full detail. MEDIUM: fewer idle loops (fans, RGB wave and flicker run at a lower update
  rate), simplified glows, no backdrop-filter. LOW: idle loops off except breathing, no flicker,
  minimal glow sprites, no grain, lower canvas resolution for the cursor trail, smooth-scroll
  smoothing reduced.
- The story itself (characters, travel, timing, nav sync) is identical on every tier. Only
  decoration scales down.
- The ?debug overlay shows the live FPS and current tier, and lets me force a tier.

Loading
- The story code and scene assets are code-split and lazy-loaded so the content appears fast;
  preload only the current and next scene.

## Site-wide features (current state: keep these, do not revert)
These were added directly in Claude Code sessions and are part of the site:
- Gravity grid: the whole site sits on a graph-paper grid; the pointer pulls the lines, and clicks
  or pings send ripples. It also paints the alternating section floor tones. Cost-reduced on lower
  tiers (coarser sampling, glow clipped to the pointer area, the pull lets go while scrolling on the
  lowest tier).
- Cursor: no moving cursor trail. Only press-and-drag drawing on empty space leaves ink (page
  anchored, fades after 1.5s), plus the custom cursor ring and click pings.
- The custom cursor (ring and pings) is ALWAYS the top layer of the site, above the image viewer /
  lightbox (project galleries, the CV preview), modals, the consent banner, the terminal and the
  debug overlay. Layering uses one z-index scale defined in the theme tokens, and the cursor and
  ink never block clicks.
- Typography: Unbounded (name and headings, loaded after first paint behind a size-matched
  fallback), Tilt Neon (header brand and neon signs), Alexandria (Arabic headings), IBM Plex Sans
  Arabic (2 weights).
- Protocol lines close each heading row with a block cursor; panels that carry protocol text have a
  header strip with three LED bytes.
- Hero entrance: the name rises out of word masks after the intro, then the other hero lines fade up.
- Hover and press: buttons step up and press down (and act immediately), tiles lift, photos zoom
  1.03, links draw an underline.
- Images: grid-pattern placeholders that fade into the image, AVIF versions of every image.
- Theme toggle (dark/light), neon scrollbar, GA4 behind a consent banner (Core Web Vitals only after
  consent), SEO (readable content, JSON-LD, llms.txt, sitemap, security headers).
- DESIGN.md and PRODUCT.md in the repo describe the design system and product; keep them in sync.

## Pak's head and the guiding line: the core loop

### The guiding line
- One continuous SVG `<path id="guide-line">` from the first scene's body to the last one. It passes
  EXACTLY THROUGH the neck point of every body (the spot where the head sits) and ENDS at the last
  body: it never continues past the final scene.
- RANDOM EVERY VISIT: the line's shape between bodies is generated fresh on each page load (a new
  random seed per visit), so the path is different every time. Within one visit it stays the same,
  so scrolling back and forth is consistent.
- It flows like WATER GOING DOWN A STREAM: it ALWAYS moves DOWNWARD (its vertical position only ever
  increases along the path, it never climbs back up), while meandering left and right in broad,
  irregular bends. Vary the bend width, count and rhythm between sections so no two look alike.
- NO sharp turns, ever: build it from smooth curves (Catmull-Rom or cubic Bezier) with a minimum
  turn radius, uses the whole site width, freely crosses under the content, and stays inside the
  viewport margins. The generator must guarantee these rules for every seed (clamp and re-roll if
  a seed breaks them).
- Style: dashed ahead of Pak, solid and glowing on the part already travelled. The line is a bright
  neon tube (a near-white core with a faint cyan and hot-pink halo).

### Going DOWN: riding the line
- While the user scrolls DOWN, the head rides the guiding line. At each body it decelerates
  smoothly as it approaches the neck point, stops there and lands (squash-and-stretch, small settle
  bounce), stays for the scene, then does an anticipation dip and accelerates off along the line
  toward the next body.
- The head travels with MotionPathPlugin along the line (align, autoRotate with a small max tilt).
  While travelling it uses the "traveling" mood, with squash and stretch when scroll speed is high.

### Going UP: flying freely
- Whenever the user scrolls UP (anywhere on the site, including back from the end), the head
  LEAVES the line and FLIES FREELY back up to the previous bodies. The line stays where it is (fully
  drawn and lit up to the furthest point reached); only Pak moves.
- The free flight is still a scripted path (generated per visit, deterministic within the visit)
  but it must FEEL free and clearly different from the way down: wide upward swoops and arcs, gentle
  banking into turns (the head tilts with the curve), a little overshoot above the target body
  before settling down onto its neck point, and the occasional playful flourish (a lazy loop or a
  quick spin), never sharp or jittery. It still lands exactly on each body's neck point with the
  same landing (squash, settle bounce).
- It uses a happy "flying" mood (eyes and LEDs brighter) while flying up.
- Switching direction mid-travel must never teleport the head: blend smoothly between the line
  path and the flight path (about 0.3 to 0.4s) from wherever the head currently is. Once landed on
  a body, both directions start from the same neck point.
- Scrolling down again after flying up: the head rejoins the line from the body it is on and rides
  it downward again.

### Both directions
- Accessories belong to the role, not the head: glasses appear when the head lands on a client body
  and disappear when it leaves. The tie is part of the client body.
- The Section 3 meeting head is the only exception: it stays on the meeting screen, off the line.
- Nav jumps still land on the target scene's first frame with the head already on that scene's body.

## Travelling objects
Each travelling object has its own kind of motion. None of them follow Pak's guiding line.

### The electric shock (Section 0): through wires
- Visible WIRES are already placed in the scene from the start: they run from the client's monitor
  (out of its back, down the desk, along the floor/wall) up to the satellite. The wires are routed
  cleanly and neatly, like real cable runs: straight segments with rounded corners, held by small
  clips, running in parallel where they share a path. They are part of the scenery at all times.
- The shock travels THROUGH the wire like real electricity: a bright, hot-white core with an electric-cyan
  glow racing along the wire, with a flickering, crackling head, tiny arcs that jump off the wire at
  the corners and clips, and a glow wake that lights the wire behind it and then fades back to dark.
  The motion is fast with irregular surges (brief stutters and bursts), not a smooth glide.
- When the shock reaches the satellite, the satellite lights up (see Section 0).

### The signal (Section 1): a curved transmission
- The signal travels from the satellite to the server along ONE SMOOTH CURVED ARC (a clean
  parabola-like curve), NOT a swerve. It looks the way signals are usually drawn: a pulse moving
  along the arc, emitting concentric wave arcs (radio-wave rings) as it goes, with a faint dotted
  or dashed arc that appears just ahead of it and fades behind it.
- It may cross under the content but stays inside the viewport margins.

### The zip file (Section 4 to 5): swerve motion
- The zip file draws NO path or trail line.
- Its flight is SMOOTH and WIDE, like a paper plane gliding: a few broad swerves (2 to 4), with
  large amplitude (up to about 40% of the viewport width), built from smooth cubic curves through a
  small number of control points. NO tight or sharp angles, no jitter.
- It uses the whole site width and may cross under the content, but always stays inside the
  viewport margins (clamp the control points).
- The zip banks gently into each turn (slight rotation following the curve) and eases out of
  its launch and into its landing.
- Utility `swervePath(source, target, seed)`: generates the path from a seeded PRNG (e.g. mulberry32);
  the swerve amplitude tapers to 0 at both ends so objects leave and land exactly on their points.
  The path is NEVER rendered.
- Fixed seed: the motion looks random but is identical every time and replays exactly
  on reverse scroll.

## Props and equipment detail (mandatory)
Props must be as detailed as the characters (same cel-shaded flat-illustration style).

### Monitors (every desk)
- Real monitors: thin bezels, a visible stand (neck and base), a cable running from the back,
  a power LED, a subtle screen glare, and screen content that glows onto the desk and the character.
- Developer desk (Sections 2 to 4), left to right in this order: the PC tower, a small gap, the
  MAIN monitor (larger, right next to the PC, in front of the developer), a clear gap, then the
  SECONDARY monitor (slightly smaller, angled a little, on the far side).
- The monitors and the PC must NEVER overlap or touch: keep visible space between the PC and the
  main monitor, and between the two monitors (stands and bezels included). Mirror the order in RTL.
- Screen content per scene: Section 2 main = code editor with syntax-colored lines, secondary =
  docs or a terminal; Section 3 = video call and mockup (see Section 3); Section 4 = see "The finished
  product".
- The client's monitor (Sections 0 and 5) gets the same level of detail.

### The PC (Sections 2 to 4)
- A BIGGER white tower case standing on the desk, with a tempered-glass side panel showing realistic
  components: motherboard, CPU with a tower cooler and its fan, RAM sticks, a GPU with its fans,
  case fans on the front and side, a PSU shroud at the bottom, and neatly routed cables inside.
- The fans spin (idle loop), with subtle RGB lighting inside the case.

### The keyboard (Sections 2 to 4)
- A mechanical gaming keyboard with individual keycaps and per-key RGB lighting that runs a slow
  rainbow wave (idle loop). A gaming mouse on a mouse pad next to it.

### The satellite (Sections 0 and 1)
- A detailed satellite: a main body with a foil-textured surface, two solar-panel wings with a cell
  grid, a dish antenna, a smaller antenna/feed horn, struts, and a blinking status light.
- It floats with a slow drift and a slight rotation. When the shock arrives it powers up: the
  panels glint, the status light turns on, and the dish glows, ready to send the signal.

### Meeting gear (Section 3)
- The developer wears a HEADSET (over-ear headphones, no boom mic).
- A SEPARATE microphone stands on the desk (on a small stand or boom arm, with a pop filter),
  positioned in front of the developer, as if he is speaking into it.

## The finished product (mandatory continuity)
- The mockup on the secondary monitor in Section 3 (wireframe: navbar, hero block, button, cards)
  becomes the FINISHED PRODUCT: a polished, colorful, real-looking version of that same landing
  page (same layout, now with real colors, images, text lines and a styled button).
- After the SHIP press, BOTH developer monitors show the finished product prominently (the main
  monitor large and centered), with a "SHIPPED" check badge on it. It should be the obvious focus
  of the moment.
- In Section 5, when the zip lands on the client's screen, it opens into the EXACT SAME finished
  product (identical design), so the viewer recognizes it as the thing that was shipped.
- Build the finished product as one shared component used by both scenes so they always match.

## Color system: monochrome base, neon city (mandatory)
The per-section color themes (blue, green, orange, purple, red, yellow) are REMOVED.

Base: alternating monochrome sections
- Every section (site content section and its story scene) alternates between two base tones.
- The alternating tones are painted by the GRAVITY GRID layer as floor tones (the story's own
  backdrop and tone washes no longer paint), see "Site-wide features".
- Dark theme (default): BLACK > GREY > BLACK > GREY ... (suggested: black #0A0A0C, grey #1A1A1E).
- Light theme: SUGAR WHITE > DARKER GREY > SUGAR WHITE > DARKER GREY ... (suggested: sugar white
  #FAF8F5, darker grey #DCDCE0).
- Adjacent sections blend with a short, soft gradient at the boundary (no harsh line).
- The light theme comes back: a theme toggle in the header, dark by default, the choice remembered
  in localStorage. Both themes must look intentional, not just inverted.

Neon city
- The whole site looks like a NEON CITY at night: bright neon glow on deep dark edges.
- Neon palette (used across content and story): electric cyan #00F0FF, hot pink #FF2E88,
  violet #B026FF, with acid lime #B8FF2E and amber #FFB020 as rare accents.
- WHITE-HOT NEON: the light itself is mostly WHITE, not the color. Every neon tube, glow and
  highlight has a near-white core (white with only a slight tint of its color, about 15 to 25%),
  and the color shows mainly as a soft, faint halo around it, the way real neon looks on camera.
  The palette colors above are the halo tints, never solid saturated fills.
- Highlight EVERYTHING with neon: headings, links, buttons, card borders, icons, dividers, the
  header, the guiding line, character rim lights, screens, and props (monitor edges, PC RGB,
  keyboard, server LEDs, the satellite). Use layered glows (a sharp bright core plus a wide soft
  bloom) so the lights feel real.
- Deep dark edges: strong vignettes, deep shadows around lit areas, and dark falloff between
  light sources, so the neon pops. Avoid flat even lighting.
- Story backgrounds get neon city details: neon tubes and signs on walls, glowing strips along
  edges, light spill and reflections on desks and floors.
- Some background neon lights FLICKER like real failing neon tubes: irregular and rare (an
  occasional quick double-blink or a brief dim-and-recover every several seconds), each light on
  its own random schedule. Only a few background lights flicker, never text, content panels or
  large areas. Keep it under 3 flashes per second (photosensitivity safety). Turn flicker off under
  prefers-reduced-motion.
- Light theme: white-hot cores disappear on a white background, so there the neon is defined by
  its tinted halo and a thin, slightly deeper-tinted outline around each light, with soft colored
  shadows. It should still read as white light, just visible.
- Text stays readable everywhere: body text is plain (no glow), with good contrast on both base tones.
- Story objects keep their meaning colors (the amber bulb, the green server LEDs, the red SHIP word).
  The SHIP word must always be the brightest red on screen.

## Art direction (placeholders must still look intentional)
- Style: flat vector illustration with depth. Rounded shapes, soft gradients, no pure black, no plain grey.
- Base: the alternating monochrome tones from the color system, with neon lighting and a subtle
  film grain overlay.
- Lighting: every scene has a light source with soft glows and contact shadows.
- Motion: anticipation, overshoot and follow-through (back.out, power3.inOut). Nothing linear.
  This overrides the `ease: 'none'` advice in the scene template: positions on the master timeline
  map to scroll, but each individual tween inside a section uses a real ease.
- Pak's head is PAK 2.0 (the current design, which replaced the legacy look): a packet device with
  a shell, a header cap with LED bytes, an antenna, side ports, a visor and LED eyes
  (src/story/pak/PakHead.tsx). Keep this identity in everything below.
- Pak 2.0 details that stay: the antenna springs with follow-through when Pak departs and lands,
  and the cap's LED bytes light in sequence as an idle loop.
- Pak must now look three-dimensional EVERYWHERE on the site (the story, the meeting screen, the
  favicon and icons, and any UI badge or toast) so he stands out from the flat illustration.
  - Build the 3D model with the img2threejs skill, using Pak 2.0 as the reference. Start from the
    existing 404 model (src/notfound/pakModel.ts) where it helps, so there is ONE shared Pak model.
  - Do NOT run live 3D in the browser, except on the 404 page, which keeps its existing live
    three.js Pak with its 2D fallback (now using the shared model).
  - Everywhere else, PRE-RENDER the model to images at build time: a sprite set covering every
    expression (neutral, focused, surprised, talking, determined, relieved, happy/satisfied, plus
    the interactive moods: sleeping, startled, dizzy, wink, and gaze directions), with and without
    glasses, at a few turn angles (about -30 to +30 degrees) so he can tilt along the guiding line.
    Lit to match the neon style (soft key light, white-hot rim light with a faint cyan/pink halo).
    WebP/AVIF at 1x and 2x, plus the favicon and app icon sizes (replacing the current icons).
  - The LED bytes and LED eyes may stay as small live overlays on top of the sprite so their loops
    keep working, as long as they line up with the 3D render at every angle.
  - Keep the model source and the render script in the repo (scripts/) so the sprites can be
    regenerated after any change.
  - The PakHead component swaps sprites (expression, glasses, angle) and keeps the existing effects
    (exclamation mark pop, nod, squash and stretch, antenna spring) using transforms only.
- Legacy WIP scenes in ../My_portfolio (hero_desk_scene.dart, server_room_scene.dart,
  dev_desk_scene.dart) are references for Sections 0 to 2: port their ideas, but this spec wins
  wherever they differ.
- The site content must stay readable on top of the story at every progress value.
- Interactive moods ARE part of the site now (keep them): Pak's gaze follows the pointer (throttled
  to about 15 Hz, off on the lowest tier), he sleeps at the 408 idle timeout, looks startled on
  reconnect, gets dizzy on 429, and winks on external links.

## Section mapping
Each scene is tied to one content section, in page order:

| Scene                   | Content section          |
| ----------------------- | ------------------------ |
| Section 0: The idea     | Home (hero)              |
| Section 1: Received     | About                    |
| Section 2: Development  | Skills                   |
| Section 3: The update   | Projects                 |
| Section 4: Ship it      | Experience               |
| Section 5: Delivered    | Contact (holds through the footer) |

If the Approach section is turned on later, it shares the scene of the section before it.
Confirm this mapping against the real nav in plan mode.

## Neon signs (mandatory, one per scene)
Every scene has its own clearly visible NEON SIGN that reflects what is happening, placed in the
scene's focal area (never under the content), in the white-hot neon style:

| Scene      | Sign                                   |
| ---------- | -------------------------------------- |
| Section 0  | "IDEA" with a small light-bulb icon    |
| Section 1  | "REQUEST RECEIVED" with a signal icon  |
| Section 2  | "BUILDING..." with a code icon `</>`   |
| Section 3  | "ON AIR" (like a studio recording light) |
| Section 4  | "SHIP IT"                              |
| Section 5  | "DELIVERED" with a check mark          |

- Signs are mounted on the scene's wall with small brackets and a visible cable.
- Sign typeface: Tilt Neon.
- A sign turns on when its scene starts (a quick, realistic neon power-on: one or two blinks, then
  steady) and stays steady while the scene plays. At most one letter may flicker occasionally.
- Signs stay in English in both languages (they are part of the illustration).

## Scene map

### Section 0: "The idea" (intro + Home)
A. On load (time-based, ~3s, skippable by scrolling):
- Black screen, a bulb flickers off/on then lights up gradually; amber glow blooms outward.
  The intro's zoom-out also zooms the gravity grid.
- Camera zooms out: the bulb is floating above the CLIENT's head.
- Client: headless body wearing a tie, sitting at a desk with ONE monitor.
  Pak's head is on the body, wearing glasses.
- Arms: one hand rests on the chin, thinking, the other on the desk. When the bulb lights up, the
  chin hand lifts a few centimeters with the index finger slightly raised (a small "aha"), then
  settles back onto the desk.
- As the zoom finishes, the site content fades/slides in on top.

B. On scroll:
- Pak's head accelerates off the client body along the guiding line; the client's arms drop into
  a relaxed pose.
- An electric shock leaves the client's monitor and races through the already-placed wires to the
  satellite (see "Travelling objects"). The satellite powers up when it arrives.
- Ends with the shock reaching the satellite and the head travelling on the line.

### Section 1: "Received" (About)
- A server room: one server with 4 ports whose LEDs blink green.
- The signal leaves the satellite's dish and travels along a smooth curved arc to the server, with
  radio-wave rings (see "Travelling objects"); the ports flash on arrival.
- A headless body (no accessories) stands next to the server, holding a laptop on one forearm.
- Pak's head arrives along the line and lands on the body, an exclamation mark pops from the head,
  the head nods.
- Arms: the laptop rests on one forearm, the other hand types slowly. When the exclamation pops,
  the typing hand pauses and lifts slightly off the keys (a small surprised pause), then resumes typing.
- Continuing to scroll: the head accelerates off along the line.

### Section 2: "Development" (Skills)
- A desk with a main monitor and a slightly smaller secondary monitor, a big white glass-panel PC
  tower on the desk, and an RGB gaming keyboard and mouse (see "Props and equipment detail").
- A headless body in a black t-shirt and black shorts (black on black) sits at the desk.
- Pak's head arrives along the line and lands on that body.
- Arms: the RIGHT hand rests on top of the head, thinking (drawn IN FRONT of the head, per the
  layering rule), with a slow, small scratch of the fingers (the elbow stays still). The LEFT hand
  is on the keyboard, typing with small, occasional finger taps.
- Continuing to scroll: the head accelerates off along the line.

### Section 3: "The update" (Projects)
- A room identical to Section 2 (reuse its scene: desk, main and secondary monitors, PC, RGB keyboard).
  This is "me".
- Meeting gear: the developer wears a headset, and a separate microphone stands on the desk in front
  of him.
- The developer body here wears a suit jacket, shirt and tie on top and red heart-pattern shorts
  underneath, with the shorts clearly visible to the viewer.
- My head arrives along the line and lands on the developer body.
- Monitor 1: a video meeting. The client is on the call: Pak's head with glasses and the tie visible.
  This meeting head STAYS on the screen; it never flies.
- Monitor 2: a mockup landing page (placeholder layout: navbar, hero block, button, cards).
- A talking cloud pops in above the client on the meeting screen (larger),
  and a smaller talking cloud pops in above my head. Both pop with scale overshoot.
- Arms: both forearms rest on the desk. While my cloud is showing, one hand turns palm-up slightly
  toward the mockup monitor (a small explaining gesture), then returns to rest.
- Continuing to scroll: only MY head accelerates off along the line.

### Section 4: "Ship it" (Experience)
- My head arrives along the line and lands on the developer body at the desk, finishing the request.
  The developer is back in black on black (black t-shirt and black shorts).
- A big button on the desk: the button IS the word "SHIP" in red (no separate button shape).
- REDESIGN the SHIP word (the current one doesn't look good). Use the impeccable skill to propose 3
  creative, distinct concepts, each shown as a rendered mockup, and wait for me to pick one.
  Constraints for every concept:
  - It is still the word "SHIP", red, the brightest red on screen, sitting on the desk, pressed by
    the hand, and it fits the white-hot neon city style.
  - Letters with real depth and material (the press must visibly push them down, not just scale).
  - The press behavior stays exactly as below: squish and dim, NO effects.
  - Built from static artwork plus transforms/opacity only, within the performance budget.
- The press is SIMPLE: NO effects at all. No flash, no confetti, no sparks, no shockwave rings or
  circles, no speed lines, no shake, no camera punch-in, no heartbeat pulse, no jelly ripple.
  Play it as beats:
  1. Reach: the body leans forward a little, the pressing hand lifts a short distance above the word
     (a natural reach, elbow bent, obeying the arm rules). Pak's face focused and determined.
  2. Press: the hand presses down on the word. The letters SQUISH (sink into their depth, around
     scaleY 0.8, scaleX 1.08) and the SHIP light DIMS (the glow fades to a low, soft level, like a
     pressed button). That is the whole effect.
  3. Release: the hand lifts off, the letters return to shape with a gentle ease (no bounce), and the
     light stays dimmed. Both monitors switch to the FINISHED PRODUCT with a "SHIPPED" check badge
     (see "The finished product"), and the zip file leaves from the button, gliding (swerve motion)
     toward Section 5.
  4. Relief (scrubbed, the LAST beat of the scene, after the zip has launched): Pak's face changes
     to a relieved expression and he exhales (head dips slightly, then rises). Then, slowly and
     calmly, the body leans WAY back in the chair (torso tilts back, the chair tips slightly, legs
     stretch out) while both arms rise naturally (elbows out wide, obeying the arm rules) and the
     hands settle behind the BACK OF THE HEAD, fingers interlaced: the classic "finally relaxed"
     pose (NOT behind the back or the torso). The hands stay in contact with the back of the head as
     it leans.
- The scene ENDS on this relaxed pose with the relief expression, held for a good stretch of scroll.
  Nothing else happens in Section 4 after it.
- Only at the very end of the section does my head move on along the line. The body keeps the
  relaxed pose (hands stay where the back of the head was) as the head leaves.

### Section 5: "Delivered" (Contact)
- The client at his computer: same client as Section 0 (headless body with tie, one monitor).
- Pak's head arrives along the line and lands on the client body; the glasses appear.
- The zip file glides in (swerve motion) and lands on the client's computer screen with a soft
  glow pop, then opens into the finished product: the exact same design shown on the developer's
  monitors in Section 4.
- Pak plays an animated expression of satisfaction (happy/satisfied expression plus a small happy
  bounce).
- Arms: when the zip lands, one hand gives a small, calm thumbs up at chest height, the other stays
  on the desk. It must be a TRUE thumbs up: the hand closed in a fist, the thumb pointing STRAIGHT UP
  (vertical), the curled fingers facing the viewer or sideways, the forearm roughly vertical.
  NOT a sideways thumb.
- The final frame holds at progress 1.0. The end.

## Verify before handing back
- Run the site and capture screenshots of the intro mid-way, then for every scene: its first frame
  (as landed on from the nav), its middle, and mid-travel through the gap to the next scene.
- Capture close-ups of the arms in every section and of each SHIP beat (reach, press with the dimmed
  light, release, and the final relaxed pose). Check every arm: fixed bone lengths, elbows bending the right way, hands
  attached and in contact with what they touch, nothing passing through the body or the desk,
  right arm in front of the head, left arm behind it, and the thumbs up pointing straight up.
- Capture a full-body close-up of every character to check clothing and body detail.
- Capture close-ups of the props: the wires and the shock mid-travel, the satellite, the signal arc,
  both developer monitors, the PC's glass panel, the RGB keyboard, the headset and desk mic, and the
  finished product on the developer's main monitor and on the client's screen side by side
  (they must match).
- Check pacing: the travel between scenes starts and ends with the gap between content sections,
  there is no pinning, and there is never a stretch of scroll where nothing happens.
- Check navigation sync: click every nav link (in both directions, in English and Arabic) and
  confirm the scene behind is at its first frame each time, with no fast-forward through other scenes.
- Check performance: no particles or shakes. Record Chrome DevTools Performance traces of a full
  scroll from top to bottom at no throttling, 4x and 6x CPU throttling, and report the FPS, long tasks
  and the most expensive paint/composite work for each scene. Meet the "Performance budget" targets.
  Confirm the automatic tier drop works and that every tier tells the same story.
- Check the neon signs: each scene's sign is fully visible in the focal area and matches the scene.
- Scrub the ?debug overlay slider forward and backward through every section transition, with
  ScrollTrigger markers on, and confirm:
  - going down, the head rides the guiding line; going up, it flies freely on a different path;
    switching direction mid-travel blends smoothly with no teleport; it stops exactly at each neck
    point and is never in two places (except the meeting head in Section 3);
  - the guiding line always moves downward, has no sharp turns, ends at the last body, and is
    different on each reload (check at least 5 reloads for rule violations);
  - the line and all flights are smooth (no sharp corners), wide, and never leave the viewport margins;
  - the swerving objects replay identically in both scroll directions;
  - one normal mouse-wheel step and one trackpad swipe each play a smooth run of frames, with no
    jumps, no sped-up motion and no noticeable delay;
  - sections alternate black/grey (dark) and sugar white/darker grey (light) with soft boundaries;
  - the next section peeks in at the bottom of the screen but the previous one never shows at the top;
  - the neon glow looks bright with deep dark edges, only a few background lights flicker, and
    flicker stops under reduced motion;
  - the PC, the main monitor and the secondary monitor never overlap, with visible gaps between them.
- Capture full-page screenshots in BOTH themes.
- Critique each screenshot against this spec and the art direction. Fix issues,
  then show me the final screenshots.
