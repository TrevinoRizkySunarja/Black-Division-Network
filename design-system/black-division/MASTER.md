# Black Division design system (MASTER)

Built by hand from the ui-ux-pro-max data (rows "Financial Dashboard", "Smart Home/IoT Dashboard";
Python not available for the generator). Two surfaces share type and spacing, not colour.

> **Current values: see "v2 (premium, 2026-12-22)" at the end of this file.** The sections above it are kept
> as history. Where they disagree, v2 wins. Token names from v1 still work.

## Brief
- Product: AI agent team that runs customer service for a small business; human approves what reaches customers.
- Surfaces: (1) **Portal + app** for the owner (control room); (2) **demo business site** with chat widget and contact form.
- Feeling: portal = calm, precise, in control, "operations room at night". Demo site = warm, local, trustworthy.

## Theme switch
Main theme is **dark ("night operations")**: near-black, tactical grid backdrop, HUD corner brackets on cards,
`//` mono labels, night-vision green signal. Light ("daylight") is opt-in via the toggle bottom-right and is
remembered per browser (`localStorage.bd_theme`). Mood inspired by night-ops military fiction; no names, logos
or assets from any existing game are used.

## Portal palette (dark, updated 2026-12-15)
ink `#07080A`, panel `#0F1113`, raised `#171A1D`, line `#24282C`, text `#E6E8E3`, muted `#8E958F`,
signal `#B4F03C` (night-vision green), ok `#3DD68C`, warn `#E0A526`, danger `#E5484D`.
Light: ink `#EEEFEA`, panel `#FFFFFF`, line `#CDD1C9`, text `#0D0F0E`, muted `#555B55`, signal `#3F6212`.

## Original portal palette (superseded)
| Token | Hex | Use |
|---|---|---|
| `ink` | `#0A0A0B` | page background |
| `panel` | `#141416` | cards, sidebar |
| `raised` | `#1C1C1F` | inputs, hover |
| `line` | `#2A2A2E` | borders, dividers |
| `text` | `#F4F4F5` | primary text |
| `muted` | `#A1A1AA` | secondary text (≥ 4.5:1 on ink) |
| `signal` | `#D4FF3A` | the one accent: focus ring, active nav, primary button (text on it: `#0A0A0B`) |
| `ok` | `#22C55E` | approve, healthy |
| `warn` | `#F59E0B` | pending, attention |
| `danger` | `#EF4444` | reject, errors |
Chart series: `#D4FF3A`, `#60A5FA`, `#F59E0B`, `#A78BFA`, `#22C55E`.

## Demo site palette (light, fictional bike shop)
`paper #FAF7F2`, `ink #1F1A14`, `rust #C2410C` (primary, white text 5.2:1), `sand #EFE7DA` (cards), `line #E2D8C8`, `muted #6B5E4E`.

## Type
- Headings: **Archivo** 600/700, tight tracking (-0.02em).
- Body: **IBM Plex Sans** 400/500, 16px base, line-height 1.6.
- Numbers, stats, IDs, timestamps: **IBM Plex Mono** 500 (tabular).
- Fonts are self-hosted via @fontsource (no Google Fonts requests: AVG, and CSP stays strict).

## Spacing, shape
4px base: 4, 8, 12, 16, 24, 32, 48, 64. Radius: 6 (inputs, buttons), 10 (cards), 999 (pills, chat bubbles).
Borders over shadows in the portal; one soft shadow on the floating chat widget only.

## Components
- Primary button: `signal` bg, ink text, 40px high, radius 6; hover brightens 8%; focus = 2px `signal` ring offset 2px.
- Secondary: transparent, `line` border, `text`; destructive: `danger` text + border.
- Card: `panel` bg, 1px `line`, radius 10, 16–24px padding, uppercase 11px mono label on top.
- Status pill: mono 12px; pending=`warn`, done=`ok`, rejected=`danger`.

## Anti-patterns (do not)
- Purple/blue gradient "AI" look, glassmorphism, glowing neon everywhere (signal is used sparingly).
- Emoji as icons; robot mascots; "magic" sparkles.
- Light grey text below 4.5:1 contrast; numbers in proportional fonts.
- Hiding the approval state: every customer-facing action must show pending/approved clearly.

---

## v2 (premium, 2026-12-22)

Spec: `docs/superpowers/specs/2026-12-22-premium-redesign-3d-design.md`. Code: `web/src/styles/tokens.css`
(CSS custom properties and Tailwind theme) and `mobile/src/lib/theme.tsx` (same values). The 3D material
values below live only here; R2 copies them into `web/src/three/materials.ts`.

**Sources (ui-ux-pro-max, run with `search.py`).** `--design-system "B2B SaaS operations dashboard dark mode
real-time monitoring"` gave the page pattern "Real-Time / Operations Landing": live status only when it is
backed by a real source, a static final snapshot under reduced motion, offscreen work paused. Its style
(glassmorphism) and fonts (Cinzel / Josefin) were rejected: glass is on our anti-pattern list and the type is
fixed by the spec. The style row "Dark Mode (OLED)" gave the base; its "vibrant neon accents" were rejected.
Motion follows `motion.csv` (hover 150-300 ms, page 200-300 ms subtle, scrubbed scroll with `scrub` 0.5-1.5,
pin at most 1-2 sections) and the quick-reference rules `exit-faster-than-enter`, `stagger-sequence`
(30-50 ms), `transform-performance` and `reduced-motion`. The 3D notes follow `stacks/threejs.csv`
(shared materials, InstancedMesh, MeshBasicMaterial for unlit parts, FogExp2, sRGB output with tone mapping).

### v2 design plan (step B)

**Named colours (night theme)**

| Name | Hex | Role |
|---|---|---|
| **Night** | `#0B0B0A` | The page and the sky. A warm near-black, never pure `#000`. |
| **Graphite** | `#131311` / `#1B1A18` | Surfaces: panels, cards, inputs, tower bodies. Depth comes from these steps plus hairlines, not from shadows. |
| **Bone** | `#ECE9E1` | Text, and the warm light of the core. The "white" of the brand. |
| **Ash** | `#979186` | Secondary text, captions, axis labels, quiet data. |
| **Phosphor** | `#A6CF6A` | The one accent. It marks focus, the active nav item, the primary action, selection and the live data path in 3D. It appears once or twice per view, never as a fill for large areas. |
| **Amber** | `#DDA23C` | Attention: pending approval and `needs_tool`. A state colour, not a second accent. |

Moss `#5CBF8E` (ok, running) and Flare `#E8695E` (danger) are state colours only. Steel `#82A8CC`
(`--bd-chart-blue`) is the second chart series only. Phosphor is the old night-vision green toned down: 51 %
saturation instead of 86 %.

**Type roles**

| Role | Face | Use |
|---|---|---|
| Display | Archivo, width 112 %, weight 600, tracking -0.03em, line-height 0.95 | Site hero and section titles, 3D captions. Width drops to 100 % under 640 px. |
| Heading | Archivo, width 100 %, weight 600 (700 for small sizes), tracking -0.02em | Portal page titles, card titles, app screen titles. |
| Body | IBM Plex Sans 400/500, 16 px, line-height 1.6 | Copy, forms, tables. |
| Data | IBM Plex Mono 500, tabular figures, slashed zero | Every number, ID, time and ticker. Also the `//` labels: 11 px uppercase, tracking 0.18em. |

**Layout concepts**

- **Public site: cinematic.** The 3D HQ stage is full-bleed and 100svh, pinned for the film (about 500vh).
  Each beat is a mono overline, one display line and one sentence, left-aligned on 5 of 12 columns; the
  scene keeps the rest of the frame. Sections breathe: `--bd-section-y` is 96-160 px and content is at most
  1200 px wide. One call to action per beat. Lists with hairlines and numbered rows replace card grids.
  Prices are one plain table, marked as indicative.
- **Portal: control room, dense but calm.** A 240 px side rail and a 48 px top bar with a mono clock and
  live state. A 12-column grid with 16 px gaps. Panels are Graphite with 1 px hairlines and quiet HUD
  corners. Tables use 40 px rows, 13-14 px text and right-aligned mono numbers. Status is a 6 px dot plus a
  word, never colour alone. Phosphor appears only on focus, the active item and the main action. The Bedrijf
  page puts the 3D explore view first (at most 56vh, explore panel on the right) and the accessible 2D lists
  under it.
- **App: one hand.** 16 pt gutters, 44 pt minimum targets and at most 5 bottom tabs. Hairline cards and large
  mono numbers on Hub. Bedrijf → afdeling → agent pushes forward (enter from the right, back to the right).
  The 2.5D map is layered SVG towers with light parallax that is off under reduced motion.

**Check against the spec's anti-goals**

| Anti-goal | How v2 avoids it |
|---|---|
| Jank, layout shift, scroll hijacking | Motion tokens animate only transform and opacity. The film is scrubbed (`scrub` 0.8) on native scroll; Lenis smooths the wheel only (touch stays native). Display blocks get a fixed line-height and a reserved min-height, so a late font swap does not push content down. |
| Motion sickness, reduced motion ignored | Under `prefers-reduced-motion` every duration token is 0 ms and `--bd-motion` is 0. The dolly becomes a cut, parallax and the breathing strips stop, and the film shows one still per beat. Camera moves never rotate more than 90° in one beat. |
| 3D as the only way in | The status colours have DOM twins (`--bd-status-*`) for the lists and panels, and every 3D state has a text label. |
| A heavy portal | Tokens add about 2 KB of CSS. Wide display type is a separate family token (`--font-display-wide`), so portal pages keep the static Archivo files and never fetch the 88 KB variable font. |
| Invented claims | Nothing in the system needs stats, logos or testimonials. Price rows say "indicatief". |
| Generic AI look | One accent, warm greys, no purple, no gradient blobs, glow only through bloom on emissive 3D parts above threshold, no card trios, no decorative badges. |

### Palette (exact values and contrast)

WCAG 2.1 contrast, computed with the relative-luminance formula. AA needs 4.5:1 for text and 3:1 for UI
boundaries.

**Night (default)**

| Token | Hex | On ink `#0B0B0A` | On panel `#131311` | On raised `#1B1A18` |
|---|---|---|---|---|
| `--bd-text` (Bone) | `#ECE9E1` | 16.2 | 15.3 | 14.3 |
| `--bd-soft` | `#BEB9AE` | 10.1 | 9.5 | 8.9 |
| `--bd-muted` (Ash) | `#979186` | 6.3 | 5.9 | 5.6 |
| `--bd-signal` (Phosphor) | `#A6CF6A` | 11.0 | 10.4 | 9.7 |
| `--bd-ok` | `#5CBF8E` | 8.7 | 8.2 | 7.7 |
| `--bd-warn` (Amber) | `#DDA23C` | 8.7 | 8.2 | 7.7 |
| `--bd-danger` | `#E8695E` | 6.2 | 5.9 | 5.5 |
| `--bd-chart-blue` | `#82A8CC` | 7.9 | 7.5 | 7.0 |
| `--bd-line-control` (input border) | `#6B665D` | 3.5 | 3.3 | 3.1 |
| `--bd-faint` (disabled, never body text) | `#5F5B53` | 2.9 | 2.8 | 2.6 |

Other night tokens: `--bd-line #2A2925`, `--bd-line-strong #3A3833`, `--bd-void #060605` (behind the 3D
stage), `--bd-on-signal #0B0B0A` (11.0:1 on Phosphor), `--bd-signal-dim` Phosphor at 12 % (Bone on it 12.1,
Ash 4.7), `--bd-signal-line` Phosphor at 40 %, `--bd-scrim rgb(6 6 5 / .72)`, `--bd-grid` Bone at 2.8 %.

**Daylight (`[data-theme='light']`)**

| Token | Hex | On ink `#F2F0EA` | On panel `#FCFBF8` | On raised `#E8E5DD` |
|---|---|---|---|---|
| `--bd-text` | `#171613` | 15.9 | 17.5 | 14.4 |
| `--bd-soft` | `#3F3C36` | 9.6 | 10.6 | 8.7 |
| `--bd-muted` | `#5C574F` | 6.3 | 6.9 | 5.7 |
| `--bd-signal` | `#3D6216` | 6.2 | 6.9 | 5.6 |
| `--bd-ok` | `#1A6E44` | 5.5 | 6.0 | 5.0 |
| `--bd-warn` | `#8A5A08` | 5.2 | 5.7 | 4.7 |
| `--bd-danger` | `#B3261E` | 5.7 | 6.3 | 5.2 |
| `--bd-chart-blue` | `#2F5F95` | 5.8 | 6.4 | 5.2 |
| `--bd-line-control` | `#8C877C` | 3.1 | 3.5 | 2.8 |

Other daylight tokens: `--bd-line #D5D1C7`, `--bd-line-strong #BDB8AC`, `--bd-faint #8E897F`,
`--bd-void #E6E3DB`, `--bd-on-signal #FCFBF8` (6.9:1 on signal).

**Status (DOM and 3D share these):** running = ok, ready = soft, needs_tool = warn, locked = faint (always
with the word "vergrendeld" or a lock icon, because faint is below 3:1).

**Demo business site (`--d-*`) and chat widget:** the dark set now uses the v2 greys; rust `#EE7A3D` stays as
the fictional client's brand colour (7.0:1 on night) and is never used on Black Division surfaces.

### Type scale

| Token | Size | Use |
|---|---|---|
| `--bd-fs-hero` | clamp 48 → 112 px | Site hero, one per page |
| `--bd-fs-display` | clamp 36 → 68 px | Site section titles, film captions |
| `--bd-fs-h1` | clamp 28 → 40 px | Portal page titles |
| `--bd-fs-h2` | clamp 22 → 28 px | Panel titles |
| `--bd-fs-h3` | 20 px | Card titles |
| `--bd-fs-lead` | clamp 18 → 22 px | Intro sentence under a display line |
| `--bd-fs-body` | 16 px | Body |
| `--bd-fs-small` | 14 px | Tables, meta (13 px is the floor for dense tables) |
| `--bd-fs-label` | 11 px | Mono `//` labels, uppercase, tracking 0.18em |
| `--bd-fs-num-xl` | clamp 36 → 56 px | Tickers on Hub and Trading |
| `--bd-fs-num` | 24 px | KPI values in dense panels |

Classes: `.bd-display`, `.bd-heading`, `.bd-num`. Tailwind: `text-hero`, `text-display`, `text-title`,
`text-lead`, `text-label`, `text-num-xl`, `font-display-wide`.

**The width axis.** The installed `@fontsource/archivo` 5.3.1 has static files only (weights 100-900, normal
width), so `font-stretch` does nothing yet. The upstream font has `wdth` 62-125. The package that ships it is
**`@fontsource-variable/archivo`** (5.3.1, OFL): import `@fontsource-variable/archivo/wdth.css`, which
declares family `'Archivo Variable'`, weight 100-900 and `font-stretch: 62% 125%` (latin file 88 KB, against
42 KB for the three static weights). `--font-display-wide` already lists `'Archivo Variable'` first, so the
wide display turns on as soon as the package is installed and imported. Only the R2 agent may edit
`web/package.json`. The app keeps system fonts. Archivo and Plex in the app would need `expo-font` assets,
which is left to R7.

### Space, radii, elevation, borders

- **Space:** 4 px base (4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 160); Tailwind's scale already matches.
  Layout tokens: `--bd-gutter` 20-48 px, `--bd-section-y` 96-160 px, `--bd-content-max` 1200 px,
  `--bd-prose-max` 38rem, `--bd-panel-pad` 20 px, `--bd-rail-w` 240 px, `--bd-bar-h` 48 px, `--bd-row-h` 40 px.
- **Radii:** xs 2 (status strips), sm 4 (chips), control 6 (inputs, buttons), card 10, panel 14 (3D stage,
  explore panel, large site frames), pill 999. Tailwind: `rounded-control`, `rounded-card`, `rounded-panel`.
- **Borders:** 1 px hairline `--bd-line`; `--bd-line-strong` on hover and selection; inputs use
  `--bd-line-control` (3:1); focus is a 2 px Phosphor outline with a 2 px offset (10.4:1 on panel).
- **Elevation (night):** level 0 is the page. Level 1 is a panel with a hairline and a 1 px inner top
  highlight (`--bd-elev-1`). Level 2 is raised (hover, selected, inputs) with a 1-2 px shadow (`--bd-elev-2`).
  Level 3 floats (popovers, explore panel over 3D, chat widget, dialogs) with a hairline-strong border and
  `--bd-elev-3`, over `--bd-scrim` for modals. Daylight uses warm brown shadows (`rgb(40 32 20 / …)`).
  Tailwind: `shadow-elev-1` to `shadow-elev-3`.

### Motion

| Token | Value | GSAP equivalent | Use |
|---|---|---|---|
| `--bd-dur-press` | 90 ms | | Button press, scale 0.97 in the app |
| `--bd-dur-hover` | 160 ms, `--bd-ease-out` | `power4.out` | Hover and focus colour, border |
| `--bd-dur-state` | 220 ms | | Expand, tabs, toggles |
| `--bd-dur-page` / `-exit` | 180 / 120 ms, out / in | `power1.inOut` | Page crossfade (View Transitions, else `.bd-page-in`) |
| `--bd-dur-panel` / `-exit` | 320 / 220 ms | | Explore side panel, sheets |
| `--bd-dur-reveal` | 560 ms, `--bd-ease-out` | `expo.out` | Caption and section reveals, rise 8 px |
| `--bd-dur-dolly` / `-out` | 1100 / 800 ms, `--bd-ease-dolly` | `CustomEase.create('bdDolly','0.6,0,0.15,1')` | Camera into and out of a tower |
| `--bd-dur-tower-open` | 700 ms, `--bd-ease-in-out`, delay 450 ms | `power2.inOut` | Floors separate while the dolly settles; 40 ms stagger per floor; agent nodes fade in after it (320 ms, 40 ms stagger) |
| `--bd-dur-tower-close` | 420 ms | `power3.in` | Floors close before the dolly out |
| `--bd-dur-ticker` / `-update` | 900 / 400 ms, `--bd-ease-ticker` | `expo.out` | Number tickers: full count on first view, short roll on live changes, never on every poll if the value is the same |
| `--bd-stagger` | 40 ms | | Lists, tool halo lighting |

Easings: `--bd-ease-out cubic-bezier(0.22,1,0.36,1)`, `--bd-ease-in cubic-bezier(0.5,0,0.75,0)`,
`--bd-ease-in-out cubic-bezier(0.65,0,0.35,1)`, `--bd-ease-dolly cubic-bezier(0.6,0,0.15,1)`,
`--bd-ease-ticker cubic-bezier(0.16,1,0.3,1)`.

- **Scroll film:** ScrollTrigger `scrub: 0.8`, one pinned section, no snapping. Lenis `lerp: 0.1`,
  `smoothWheel: true`, touch stays native. Scrolling back rewinds.
- **CameraRig smoothing:** damping λ 4 for the zoom (98 % there in about 1 s) and λ 2.5 for the film camera
  (as in `THREE.MathUtils.damp`).
- **Ambient loops:** running strips breathe ±15 % over 2.4 s and the pending glow pulses over 1.6 s. Both stop
  when the canvas is off-screen, when the tab is hidden, and under reduced motion.
- **App:** `motion` in `theme.tsx`: page push 280 ms (exit 200), springs `screen {damping 26, stiffness 240}`
  and `press {damping 18, stiffness 420, mass 0.6}`, press scale 0.97. Haptics fire on approve and reject only.
- **Reduced motion:** all `--bd-dur-*` tokens become 0 ms, `--bd-motion` becomes 0, and JS multiplies its
  durations by `--bd-motion` (or `motion` × 0 in the app).

### 3D materials

`MeshStandardMaterial` unless marked *basic* (`MeshBasicMaterial`, unlit and cheaper). Hex values are sRGB,
because three's colour management converts them. For *basic* materials, "emissive" means
`color.multiplyScalar(intensity)`. One instance per row, shared across meshes. Agent nodes and particles are
instanced.

**Pipeline:** output `SRGBColorSpace`, Neutral tone mapping (it keeps hues), exposure 1.0 at night and 1.1 at
dawn. The composer works in HalfFloat. Bloom: `luminanceThreshold 1.0`, `luminanceSmoothing 0.2`,
`intensity 0.5`, `mipmapBlur`, `radius 0.6`. The intensities below are chosen so that only the parts marked
"blooms" pass the threshold. Vignette: `offset 0.3`, `darkness 0.55`. Noise: `opacity 0.035`, overlay.

| Part | Base hex | Roughness | Metalness | Emissive hex | Emissive intensity |
|---|---|---|---|---|---|
| Foundation slab (Kennisbank) | `#161513` | 0.90 | 0.05 | — | 0 |
| Foundation edge and bevel | `#22211D` | 0.60 | 0.30 | — | 0 |
| Foundation grid engraving | `#2E2C27` | 0.80 | 0.10 | `#A6CF6A` | 0.12 |
| "Kennisbank" label | `#2E2C27` | 0.80 | 0.10 | `#ECE9E1` | 0.35 |
| Core shell (monolith) | `#1C1B18` | 0.30 | 0.70 | — | 0 |
| Core light column | `#2A2925` | 0.20 | 0.00 | `#F3EEDF` | 0 → 2.0 with `coreFlow` (blooms at full) |
| Tower body | `#1E1D1A` | 0.72 | 0.20 | — | 0 |
| Tower fins | `#2A2925` | 0.50 | 0.45 | — | 0 |
| Tower cap | `#26241F` | 0.55 | 0.35 | — | 0 |
| Tower floor edges (activation) | `#1E1D1A` | 0.60 | 0.20 | `#D9D2C0` | 0 → 0.5 with `activation` |
| Tower hover / focus edge | *basic* `#A6CF6A` | — | — | — | 1.6 hover, 2.2 focused (focused just blooms) |
| Status strip: running | *basic* `#5CBF8E` | — | — | — | 3.0, breathing 2.6-3.4 (blooms) |
| Status strip: ready | *basic* `#BEB9AE` | — | — | — | 1.2 (no bloom) |
| Status strip: needs_tool | *basic* `#DDA23C` | — | — | — | 3.0 (blooms) |
| Status strip: locked | *basic* `#5F5B53` | — | — | — | 0.6, plus a hatched texture (no bloom) |
| Pending approval glow | *basic* `#DDA23C`, additive | — | — | — | pulse 1.6 → 3.0 |
| Agent node (opened tower) | *basic*, status colour | — | — | — | running 2.6, ready 1.0, needs_tool 2.6, locked 0.5; disabled × 0.4 |
| Halo ring | `#24231F` | 0.40 | 0.60 | — | 0 |
| Tool node | `#2A2925` | 0.45 | 0.50 | `#E9E2D2` | 0 unlit → 1.6 lit by `toolsLit` (blooms subtly) |
| Conduit tube | `#1F1E1B` | 0.35 | 0.60 | — | 0 |
| Conduit inner line | *basic* `#A6CF6A` | — | — | — | idle 0.3 → 1.6 with `coreFlow`; `pulse` 2.6 (blooms) |
| Data particles | *basic* `#C2E08F`, additive, opacity 0.9 | — | — | — | 2.2 (blooms) |
| City lights (far grid) | *basic* `#D9CDB0`, points | — | — | — | 1.2 night, 0.4 at dawn |
| Rain | *basic* `#8A867C`, lines | — | — | — | opacity 0.10 night, 0.04 dawn |

**Fog** (`FogExp2`, tuned for a ring radius of about 6 units and a city 40-80 units out; the city should be
about 70 % fogged): night `#0E0E0C`, density 0.035; dawn `#3B342D`, density 0.025. Blend by `dawn`.

**Sky** (vertical gradient on a back-side sphere, *basic*, no fog, `depthWrite false`):

| Stop | Night | Dawn |
|---|---|---|
| Zenith | `#050505` | `#1B2230` (slate, never purple) |
| Middle | `#0B0B0A` | `#4A4038` (umber) |
| Horizon | `#191814` (warm haze) | `#C08558` (amber) |

**Lights**

| Light | Night | Dawn |
|---|---|---|
| Hemisphere (sky / ground) | `#2B2A26` / `#0B0B0A`, 0.5 | `#5A5852` / `#2A241E`, 0.7 |
| Key, directional | moon `#B9C0C6`, 1.05, high from the left (-8, 14, 6) | sun `#F0B27A`, 1.6, low from the east (12, 3, -4) |
| Rim, directional | `#ECE9E1`, 0.35, from behind | `#F3D9B5`, 0.5 |
| Core point light | `#F3EEDF`, 0 → 6 with `coreFlow`, distance 10, decay 2 | same |

### v2 anti-patterns (do not)

- A second accent colour, or Phosphor used as a large fill (hero backgrounds, full-width bars).
- Neon: saturated greens like the old `#B4F03C`, text-shadow glows, outer glows on DOM elements. In 3D, glow
  comes only from bloom above threshold.
- Purple or blue "AI" gradients, gradient blobs, mesh gradients, glassmorphism and backdrop blur on content.
- Card trios, bento grids of identical cards, decorative badges ("NEW", "AI-powered"), icon-in-a-circle rows.
- Cool blue-grey neutrals mixed with the warm greys; pure `#000` or pure `#FFF` as page colours.
- Motion without a cause: perpetual floating, parallax on text, scroll-jacking, snapping the film, camera rolls,
  more than two animated elements per view, exits slower than entries.
- Animating `width`, `height`, `top` or `left`; layout shift from late fonts.
- Information that only exists in 3D or only in colour (status always has a word).
- Names, logos, insignia or assets from any game or brand; fake clients, numbers or testimonials.

## v3 worlds (public home page, 2026-12-25)

Extends v2 for the home page only: every v2 token keeps working, and the portal does not change. Where v2 and
v3 disagree (one accent colour, no glow, no camera moves), v3 wins inside `.w-site` and v2 everywhere else.
Source of the values: `web/src/worlds/worlds.ts` (names, words, colours), `web/src/worlds/ui/worlds.css` (page),
`web/src/worlds/engine/` (light) and `web/src/worlds/film/timeline.ts` (time).

### Colour per world

One world owns the window at a time. The accent goes on the button, the active light in the dock, the hero
object and the lit edges of the word. The light is for highlights and small coloured text.

| World | Word | Accent `--a` | Light `--l` | Accent on `#0B0B0A`, and `#0B0B0A` on accent |
|---|---|---|---|---|
| AI-chatbots | ANTWOORD | `#A6CF6A` | `#E9F5D2` | 11.0 |
| Software en apps | BOUWEN | `#5B9DFF` | `#C9DEFF` | 7.2 |
| Research, marketing en sales | VINDEN | `#FF8A4C` | `#FFD9BF` | 8.4 |
| Administratie | OP ORDE | `#E3D6B4` | `#FFFFFF` | 13.6 |
| Advertising | GEZIEN | `#FF4D6D` | `#FFC2CC` | 6.1 |
| Faceless media | ZONDER GEZICHT | `#9B7BFF` | `#DDD2FF` | 6.3 |
| Data-analyse en data science | INZICHT | `#63D8E6` | `#E2FBFF` | 11.7 |
| Boekverkoop | UITGEVEN | `#F2B04A` | `#FFE7BD` | 10.4 |
| Trading (papier) | BEWIJS | `#3DDC97` | `#FF6B5E` | 11.1 |

### Light

- The room is near black. Colour comes from lamps: a faint glow behind the object, one lamp on the left, and
  both again in a wet floor.
- Order of brightness: hero object, lit edges of the word, loose parts, letter faces, room. Pale materials
  (paper, pages) get a low `lamp` and `paper` in `recipes.ts`, or they burn out in the bloom.
- Large parts in the accent colour get a low `tint`.
- The city is night at the start and first light at the end. It never becomes full day behind text.

### Type

- The giant word is 3D: extruded Archivo, wide on landscape and condensed in two lines on portrait. It is
  decoration, so the name of the world is always real text as well.
- Real text stays in HTML: status, name (`.w-name`), line (`.w-lead`), three facts, one line per role.
- Colours of text: `#ECE9E1` for headings, `#DCD8CE` for running text. Coloured text only for the status line
  and the names of the roles.

### Layout

- The scene fills the window. No picture column, no lines between blocks, no black bands at any width.
- Landscape: name bottom left, button bottom right, dock bottom centre, facts around the object. The towers of
  the city stand right of the words.
- Portrait: object in the upper half, then text, button and dock, in that order.
- Text, button, dock, menu and chat button never overlap, also while scrolling. Loose parts shrink to nothing
  before they reach text or menu (`roomFor` in `engine/Flock.ts`).
- Targets are at least 44 px. One element scrolls: the page.

### Motion

- Native scroll is the clock; nothing is pinned to a step and nothing blocks the scroll. The film follows with a
  short glide and runs the same way backwards.
- Per world 3.3 screens: arrival, inside (the object opens), team (five lights pass a job on), exit.
- Text arrives from above its place and only trails upwards at speed.
- Pointer: lamp and camera lean. Drag or swipe turns the object. Left and right arrow keys go to the next world.
- Per-frame variables (`--v`, `--px`) go on the visible text only. On the page itself they restyle everything
  in every frame.

### Transitions

A transition is something from the scene that fills the window and is the next scene.

| Kind | Where | What fills the window |
|---|---|---|
| shutter | city → chatbots, ads → faceless, together → contact | the dark: the light goes out and one rim comes back |
| silhouette | chatbots → software, faceless → data | the shape of the object becomes a window |
| particles | software → growth, data → books | the object falls into points that gather into the next one |
| iris | growth → admin, trading → together | the lens opens |
| sheets | admin → ads, books → trading | paper and pages turn |

### Without motion

With `prefers-reduced-motion`, without WebGL, or by choice, the same frame shows standing shots of the film
(`web/src/site/assets/stills/`), each with a soft fade. The old text is gone before the new text comes. "Met
beweging bekijken" sits in the first view and the choice is remembered. Take new shots when the light changes.

### Budget

First view under 300 kB of script before 3D loads. Only the current world and its neighbours are in memory.
Phones start on a light tier and never climb to refraction or shadows, because making those shaders halfway
stops the film for a second.
