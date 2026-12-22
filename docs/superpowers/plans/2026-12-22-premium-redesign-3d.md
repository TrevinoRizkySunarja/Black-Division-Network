# Premium redesign with 3D: implementation plan

> **For agentic workers:** this plan is executed as a swarm (dispatching-parallel-agents). Each task's tests
> are written first.

**Goal:** a premium v2 design system, a three.js headquarters scene, a scroll film, department zoom, and a
restyled site, portal and app.

**Spec:** `docs/superpowers/specs/2026-12-22-premium-redesign-3d-design.md`. The company map data comes from
`docs/superpowers/specs/2026-12-22-company-map-and-trading-desk-design.md`.

## Global constraints

**Where to work**

- Worktree `C:\Users\serve\Development\BD-Business-company`, branch `feat/company-map-trading`.
- Never touch `C:\Users\serve\Development\BD-Business`.
- Agents never commit, push, stash, reset or switch branches.
- Only the R2 agent edits `web/package.json`.

**Stack and budget**

- three ^0.188, @react-three/fiber ^9.8, @react-three/drei ^10.7, @react-three/postprocessing (latest
  compatible), gsap ^3.15 with ScrollTrigger, lenis ^1.3.
- Budget: DPR 1.5 or less, 150k triangles or fewer, 100 draw calls or fewer. Use `frameloop="demand"` when
  idle, and pause when off-screen.
- 3D only loads through `React.lazy` in its own chunk. Portal pages without 3D must not grow by more than
  10 KB gzipped (check with `npm run build`).

**Fallbacks and accessibility**

- Reduced motion: still frames and instant transitions.
- No WebGL: an SVG fallback.
- Every department and agent can be reached by keyboard in the DOM.

**Tokens**

- Existing CSS variable names in `web/src/styles/tokens.css` keep working. You may add names and change
  values, but never rename or remove one.

**Department keys and names**

| Key | Dutch name |
| --- | --- |
| sales | Sales |
| deals | Deals |
| marketing | Marketing |
| customer | Klant |
| operations | Operatie |
| backoffice | Backoffice |
| intelligence | Intelligence |
| trading | Trading (papier) |

**Tool keys:** inbox, crm, calendar, chat, payments, books, files, calls.

**Commands**

- Web: `cd /c/Users/serve/Development/BD-Business-company/web && npx vitest run <path>`, then
  `npx tsc --noEmit -p tsconfig.app.json` and `npm run build`.
- Mobile: `cd .../mobile && npx jest --ci`, then `npx tsc --noEmit`.

## Shared 3D interfaces (the contract between R2, R3, R4 and R6)

```ts
// web/src/three/layout.ts
export type DeptKey = 'sales'|'deals'|'marketing'|'customer'|'operations'|'backoffice'|'intelligence'|'trading'
export type ToolKey = 'inbox'|'crm'|'calendar'|'chat'|'payments'|'books'|'files'|'calls'
export const DEPARTMENTS: { key: DeptKey; name: string; line: string }[]   // in the order above
export const TOOLS: { key: ToolKey; name: string }[]
export function towerPosition(key: DeptKey): [number, number, number]       // a ring, radius RING_RADIUS
export function toolPosition(key: ToolKey): [number, number, number]
export const RING_RADIUS: number

// web/src/three/camera/poses.ts
export type Pose = { position: [number,number,number]; target: [number,number,number]; fov: number }
export const POSES: { overview: Pose; establishing: Pose; halo: Pose; core: Pose; dawn: Pose }
export function towerPose(key: DeptKey): Pose                              // close-up for the zoom
export function lerpPose(a: Pose, b: Pose, t: number): Pose

// web/src/three/hq/HQScene.tsx (inside a <Canvas>)
export type AgentDot = { key: string; name: string; status: 'running'|'ready'|'needs_tool'; enabled: boolean; locked: boolean }
export type HQState = {
  toolsLit: number                                 // 0..1, lights the halo nodes in order
  coreFlow: number                                 // 0..1, conduit particles and core ignition
  activation: Partial<Record<DeptKey, number>>     // 0..1 per tower
  dawn: number                                     // 0..1, light shift
  focus: DeptKey | null                            // opened tower (zoom)
  openness: number                                 // 0..1, tower floors separating
  agents?: Partial<Record<DeptKey, AgentDot[]>>    // nodes when opened
  pending?: Partial<Record<DeptKey, number>>       // approval glow
  pulse?: DeptKey | null                           // conduit pulse (approval beat)
}
export function HQScene(props: { state: HQState; onSelect?: (key: DeptKey) => void; onHover?: (key: DeptKey|null) => void }): JSX.Element

// web/src/three/camera/CameraRig.tsx (inside a <Canvas>)
export function CameraRig(props: { pose: Pose; smoothing?: number }): null   // damps toward pose, invalidates while moving

// web/src/three/Stage.tsx (a DOM component, lazy-loads the canvas)
export function Stage(props: { children: React.ReactNode; fallback: React.ReactNode; className?: string; label: string }): JSX.Element
export function supportsWebGL(): boolean
export function prefersReducedMotion(): boolean
```

---

### R1: design system v2 (website design flow steps A and B)

**Files:**

- Modify: `design-system/black-division/MASTER.md` (new section "v2 (premium, 2026-12-22)"), `web/src/styles/tokens.css`, the mobile theme file(s) (find them under `mobile/src`).
- The 3D material palette goes only into MASTER.md v2 (section "3D materials", with hex values, roughness, metalness and emissive intensity). R2 owns `web/src/three/materials.ts` and copies those values.

**Steps:**

- [ ] Step A: build the v2 system from the ui-ux-pro-max data, using the skill's `references/quick-reference.md` and `data/*.csv`. Python is now installed, so `search.py` can be tried too. The system covers:
  - palette (hex), type scale (Archivo variable with the width axis for display, Plex Sans, Plex Mono);
  - spacing, radii and elevation;
  - motion tokens (durations and easings);
  - the 3D material palette;
  - anti-patterns.
- [ ] Step B: a design plan of 4 to 6 named colours with roles, type roles and the layout concept for site, portal and app. Check it against the spec's anti-goals.
- [ ] Write the tokens. Keep every existing variable name working.
- [ ] Verify: `npx vitest run` and `npm run build` pass, and mobile `npx tsc --noEmit` passes.

### R2: the 3D core

**Files:**

- Modify: `web/package.json` (install the 3D and motion deps).
- Create:
  - `web/src/three/{layout.ts,Stage.tsx,webgl.ts}`;
  - `web/src/three/camera/{poses.ts,CameraRig.tsx}`;
  - `web/src/three/hq/{HQScene.tsx,Foundation.tsx,Core.tsx,Tower.tsx,ToolsHalo.tsx,Conduits.tsx,AgentNodes.tsx,Atmosphere.tsx}`;
  - `web/src/three/post/Effects.tsx`;
  - `web/src/three/lab/HQLab.tsx`, a dev-only route `/lab/hq` with sliders for every HQState field;
  - tests `web/src/three/*.test.ts`.

**Tests first:**

- `towerPosition places 8 towers on a ring of RING_RADIUS, evenly spaced`.
- `towerPose looks at its tower from outside the ring`.
- `lerpPose at 0 and 1 returns the ends`.
- `supportsWebGL returns false when getContext returns null`.
- `prefersReducedMotion reads matchMedia`.
- `Stage renders fallback without WebGL`.
- `Stage renders fallback under reduced motion when told to`.

**Build:**

- The scene follows spec §The scene.
- Agent nodes and rain are instanced.
- Bloom applies to emissive parts only.
- Register `/lab/hq` only when `import.meta.env.DEV` is true.

**Verify:** the tests, tsc and build pass. The 3D chunk is separate in the build output. Report the chunk
sizes.

### R3: the scroll film (after R2)

**Files:** create `web/src/three/film/{timeline.ts,timeline.test.ts}`,
`web/src/site/sections/ScrollFilm.tsx` (with test), and `web/src/site/sections/film/{PhoneBeat.tsx,ReportBeat.tsx,Captions.tsx}`.

**Interface:** `export function filmAt(progress: number): { pose: Pose; state: HQState; caption: string|null; phone: number; report: number; beat: 'establishing'|'tools'|'core'|'departments'|'approval'|'dawn' }`.
Progress is clamped to 0..1. The function is pure and continuous: no jumps between beats.

**Tests first:**

- `beats follow the spec ranges` (0.05 → establishing, 0.2 → tools, 0.35 → core, 0.5 → departments,
  0.78 → approval, 0.9 → dawn).
- `toolsLit rises from 0 to 1 across the tools beat`.
- `departments activate in DEPARTMENTS order`.
- `output is continuous` (sample 1000 steps; no pose jump larger than a threshold).
- `progress outside 0..1 is clamped`.
- `ScrollFilm shows the still-frame list under reduced motion`.

**Build:**

- A pinned section of about 500vh.
- GSAP ScrollTrigger scrub feeds `filmAt`, and Lenis gives smooth scroll.
- Rendering pauses when the section is off-screen.
- Captions are DOM text with `aria-live="polite"` off. The full story is also in a visually hidden list for
  screen readers.

### R4: department zoom (after R2)

**Files:** create
`web/src/three/zoom/{focusMachine.ts,focusMachine.test.ts,DepartmentExplorer.tsx,DepartmentPanel.tsx,DepartmentPanel.test.tsx}`.

**Interfaces:**

```ts
export type FocusState = { phase: 'idle'|'opening'|'open'|'closing'; key: DeptKey|null; t: number }
export function focusReducer(s: FocusState, e: {type:'select';key:DeptKey}|{type:'close'}|{type:'tick';dt:number}): FocusState
// durations from motion tokens; selecting another key while open goes closing -> opening
export function DepartmentExplorer(props: { agents: Partial<Record<DeptKey, AgentDot[]>>; pending?: Partial<Record<DeptKey,number>>; initial?: DeptKey|null; onChange?: (key: DeptKey|null) => void; renderPanel?: (key: DeptKey) => React.ReactNode }): JSX.Element
```

**Tests first:**

- `select from idle goes opening then open after the duration`.
- `close goes closing then idle`.
- `select another while open goes through closing`.
- `Escape closes`.
- `the panel lists agents with Dutch status labels`.
- `department buttons are focusable and Enter selects`.
- `onChange fires with key and null`.

**Build:**

- Raycast hover and click.
- Dim the other towers.
- Open the floors, with `openness` following t.
- The camera uses `towerPose`.
- The DOM button list doubles as the keyboard and screen-reader path.
- `initial` and `onChange` let the site sync the hash `#afdeling=<key>` and the portal sync its route.

### R5: site rebuild (after R1, R3 and R4)

**Files:**

- Modify: `web/src/site/HomePage.tsx`.
- Create: `web/src/site/sections/*`.
- Keep: `ContactForm.tsx` and the chat widget.

**Sections:** as in the spec §Website sections, with a static agent catalogue for the explorer, using the
same slugs, names and jobs as `api/database/seeders/data/company.php`.

**Tests:**

- `HomePage renders all section headings`.
- `prices show indicative ranges`.
- `contact form still submits` (the existing tests stay green).

**Website design flow steps C to E:** critique and polish, the guideline review, and screenshots at 390 and
1440 px.

### R6: portal restyle and the 3D Bedrijf page (after the company swarm lands, and after R1 and R4)

**Scope:**

- Every portal page gets v2 styling.
- `PortalLayout` gets the refined nav and page transitions.
- The `CompanyPage` leads with `DepartmentExplorer` on live data from `/api/company` and
  `/api/departments/{key}`, and the 2D view stays.
- Number tickers on Hub and Trading.
- Every existing test stays green, and new tests cover the explorer integration with mocked data.

### R7: app restyle and the 2.5D map (after the company swarm lands, and after R1)

**Scope:**

- Every screen gets the v2 theme.
- Reanimated transitions between Bedrijf, afdeling and agent.
- A 2.5D layered map on the Bedrijf screen: SVG towers with parallax.
- Haptics on approve and reject.
- Every existing test stays green, and new tests cover the map's press-to-navigate.

### R8: checks (controller)

- impeccable critique, then fixes and polish.
- web-design-guidelines review: zero high-severity findings.
- Screenshots of every site and portal page at 390 and 1440 px in the built-in browser.
- Emulator screenshots of the app.
- Performance: fps in the browser at DPR 1.5, chunk sizes.
- One fresh reviewer on the whole branch.
