# Premium redesign with 3D, scroll film and department zoom: design

Date: 2026-12-22. Status: approved by Trevino ("Ja, bouw de redesign"). The 3D work is in JavaScript (three.js)
and built as a swarm, in detail.

## Intent

The website, portal and app should look and feel like a product that cost thousands of euros:

- a scroll-driven "video" that moves through the company;
- interactive 3D where you can zoom into each department;
- smooth transitions;
- careful detail everywhere.

The dark "night operations" identity stays the base.

## Goals

1. **Design system v2.** A premium version of the existing system:
   - palette with exact hex values, type scale and spacing;
   - radii, elevation and motion tokens;
   - a 3D material palette.

   It is written into `design-system/black-division/MASTER.md` (new "v2" section), `web/src/styles/tokens.css` and the app theme.
2. **A 3D headquarters scene** in three.js (React Three Fiber). It is the company map from the company-map
   design, in 3D:
   - a foundation slab = the knowledge base;
   - a central core = Claude;
   - eight department towers in a ring;
   - a halo of eight tool nodes above, joined to the core by light conduits.
3. **Scroll film on the public site.** A pinned section whose camera path and story beats follow the scroll
   position. Scrolling back rewinds.
4. **Department zoom.**
   - Clicking, tapping or pressing Enter on a tower moves the camera in.
   - The tower opens into floors and shows its agents as light nodes coloured by status.
   - A side panel lists the agents.
   - Esc, back or a click outside zooms out.
   - This works on the site (with the static catalogue) and in the portal Bedrijf page (with live data).
5. **Restyled surfaces.** Site, portal and app are restyled with v2. They get page transitions, number
   tickers and refined type and spacing. Every feature keeps working as it does today.
6. **App.** v2 tokens, animated transitions Bedrijf → afdeling → agent, and a layered 2.5D map built from
   react-native-svg and Reanimated. Real 3D stays on the web.

## Non-goals

- No mp4 file and no Higgsfield video. The film is rendered live. Pre-rendering it to frames for social
  media is a later option.
- No new product features. Data, permissions and API stay as they are; the company map and trading desk
  come from the other design.
- No 3D in the mobile app.

## Anti-goals

- **Jank.** Under 50 fps on a mid laptop, layout shift on load, or scroll hijacking that breaks native
  scrolling, keys or touch.
- **Motion that makes people sick, or that ignores `prefers-reduced-motion`.**
- **3D that is the only way to reach information.** Every department and agent is also in an accessible DOM
  list or panel, reachable by keyboard.
- **A heavy portal.**
  - Three.js may only load in a lazy chunk, after first paint, and only on pages that show 3D.
  - Portal pages without 3D must not grow by more than 10 KB gzipped.
- **Invented claims on the site.** No fake clients, testimonials, logos, statistics or results. Prices come
  from the business model canvas, marked as indicative.
- **Generic AI-looking design.**
  - No card trios, gradient blobs, neon glow everywhere, purple presets or decorative badges.
  - No names, logos or assets from any game or brand. The mood only.

## Constraints

**3D and motion stack**

- three 0.188, @react-three/fiber 9, @react-three/drei 10, and @react-three/postprocessing for subtle bloom,
  vignette and grain.
- gsap 3 with ScrollTrigger, and lenis 1 for smooth scroll. Native scroll stays the source of truth.

**Performance budget**

| Item | Budget |
| --- | --- |
| Device pixel ratio | 1.5 or less |
| Triangles | 150k or fewer |
| Draw calls | 100 or fewer (agent nodes and particles instanced) |
| Rendering when idle | `frameloop="demand"` |
| Rendering while scrolled out of view | paused |
| Site JS before the 3D chunk | 250 KB gzipped or less |

**Fallbacks**

- Without WebGL: a static SVG map with the same department buttons.
- With reduced motion: one still frame per film beat, and instant zoom transitions.

**Rest**

- Accessibility: WCAG 2.1 AA contrast, focus visible, all controls keyboard-operable, text alternatives
  for the 3D.
- Fonts stay self-hosted (@fontsource). There are no new third-party requests.
- Tests: the pure logic is unit-tested (film timeline, focus state machine, layout, WebGL detection). The
  visuals are checked with screenshots at 390 and 1440 px in the browser.
- Process: the website design flow, steps A to E (design system → design plan → critique and polish →
  guideline review → screenshot tests).

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **A. Live three.js scene, scroll-scrubbed (chosen)** | Sharp at every size. One scene serves the film, the zoom and the portal. Smaller than a video. Needs WebGL and careful performance work. |
| B. Pre-rendered image sequence or mp4, scrubbed on scroll | Works without WebGL, but is heavy (tens of MB), blurry on large screens, and can't be interactive. |
| C. CSS and SVG only, parallax | Light, but it can't deliver real 3D zoom into departments, which Trevino asked for. |

## The scene

- **Foundation:** a dark slab with an engraved grid, carrying the label "Kennisbank".
- **Core:** a vertical monolith with an inner column of light.
- **Departments:** eight towers on a ring. They share one architectural language (stacked slabs with fins)
  but each has its own silhouette. An emissive status strip runs on each tower.
- **Tools:** a halo ring of eight nodes above. Conduits run from the halo to the core, and data moves as
  particles along curves.
- **Atmosphere:** fog, faint rain, a distant grid of city lights, and a night gradient sky.
- **Post-processing:** subtle bloom on emissive parts only, a vignette and low film grain.
- **Design system:** the design-system step fixes the material palette.

## Film beats (scroll progress 0 to 1, pinned for about 500vh)

| Progress | Beat |
| --- | --- |
| 0.00–0.12 | Establishing shot. Dark HQ, heading and one call to action. |
| 0.12–0.28 | The tools halo lights up node by node. Captions name the 8 tools. |
| 0.28–0.42 | Data flows down the conduits into the core, and the core ignites ("Claude leest alles"). |
| 0.42–0.70 | The camera orbits. The departments activate one by one, each with its Dutch name and one line on what it does. |
| 0.70–0.85 | Approval. A phone (DOM overlay) slides in with an action and "Goedkeuren", and the conduit to Klant pulses. |
| 0.85–1.00 | 07:00. The light shifts to dawn, the one-page report card appears, then the call to action. |

## Website sections

1. Opening (3D HQ).
2. Scroll film.
3. Explore the departments (zoom).
4. How approval works.
5. The 07:00 report.
6. What the chatbot never does (the existing content).
7. Indicative prices: setup €250–€500, then €49–€99 a month.
8. FAQ.
9. Contact, with the live chat.

All copy is in Dutch, plain and concrete.

## Portal and app

**Portal:**

- The Bedrijf page leads with the 3D explore view on live data:
  - status lamps per agent;
  - a glow for pending approvals;
  - "vergrendeld" markers.
- The 2D lists stay underneath, as the accessible view.
- Every page gets v2 styling, page transitions (View Transitions API where supported, otherwise a 180 ms CSS
  fade), and number tickers on Hub and Trading.

**App:**

- v2 tokens.
- Reanimated transitions between Bedrijf, afdeling and agent.
- A 2.5D map: layered SVG towers with parallax on scroll.
- Haptics on approve and reject, using expo-haptics, added with `npx expo install` if it is missing.

## Left to the builders

- The exact geometry and materials, within the performance budget.
- Caption copy.
- The motion curves, from the motion tokens.
- The exact layout of the explore panel.

The design-system step sets the palette and type, inside these rules:

- dark base;
- one restrained signal accent, not neon;
- warm-neutral greys;
- Archivo (with the variable width axis for display), IBM Plex Sans and IBM Plex Mono.
