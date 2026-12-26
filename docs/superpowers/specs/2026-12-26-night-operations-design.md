# Night Operations: covert theme, base of operations, own section per department

Date: 2026-12-26. Asked for by Trevino on 2026-12-26 ("Swarm, Enhance, Reflect, Adjust, Deploy"). This file is the
shared contract for the swarm. If a contract has to change, tell the controller; don't change it alone.

## What Trevino asked

1. The giant words behind the objects are too big to read on his screen (about 1850 x 915). Make them smaller, or different.
2. After login every department has its own section: access, editing, putting things there, managing it.
3. Every department worked out in depth, with explanation and agents. **We do this one department at a time, on his
   command.** This round builds the section for all nine; the deep work per department starts when he names one.
4. Effects and colours are good, but it has to be more mysterious. Theme: a military unit so secret that hardly
   anyone knows it exists, The Black Division. "Ghost. In and out, clean."
5. The opening city becomes a **base of operations** for a future soldier unit, with far more detail. Motto:
   **"Night Operations. You sleep, we do the task."** Techniques asked for: procedural noise, normal mapping, roughness
   maps, ambient occlusion, soft directional shadows, subsurface scattering, planar reflection, water caustics,
   Fresnel rim light, volumetric fog, emissive bloom, ACES filmic tone mapping.
6. Smoother transition when you open a service page.

Everything is our own design. No name, logo, emblem, uniform, vehicle or layout from an existing game, film, brand or
army. No weapons, no flags, no real insignia: the unit works, it does not fight. Existing hard limits stay: trading is
paper only and not for sale, a person approves everything that goes out, no invented clients or results.

## Mood: how mystery is made

- **You see less, and it is worth more.** Things come out of fog and darkness; one lamp, a rim of light, then the
  object. Colour stays strong, but only where the light is. Black is the ground of every picture.
- **A sweep, not a show.** A world is found: a searching beam passes over the dark object, then it wakes in its colour.
- **Leaving no trace.** Exits dissolve into fog or close like a shutter; nothing flashes.
- **Language.** Short, calm, a little dry. Nothing theatrical and no fake secrets ("TOP SECRET" stamps, fake
  coordinates, clearance levels, code rain). A visitor who owns a bakery must still understand every line.
- Hero copy: h1 "Night Operations." with "Jij slaapt. Wij doen het werk." under it, then one plain sentence that says
  what we do (chatbots, software, marketing, administratie, advertenties, video, data and books; a team of five AI agents per
  part; you decide what goes out). Contact or footer may carry "In en uit. Zonder sporen." once.

## The base (scene `three/hq`)

A hidden night base on black water at the foot of a cliff: a basalt shelf with a low, angular command post dug into the
rock, and **nine hardened modules** around it, one per department, each with its own silhouette that hints at its work and
one strip in its own colour. Between them: gantries, cable trays, landing pad with dim edge lights, antenna mast and
dish, stacked crates, a slipway with a low black craft half out of the water, a tent of stretched canvas lit from
inside. A few still figures in our own plain hooded night gear with a single dim optic, seen from behind or as
silhouettes, so the size reads. Fog lies low over the water. The far city disappears: a coast line with a few lights.

| Technique | Where it must be visible |
| --- | --- |
| Procedural noise, normal and roughness maps | rock, wet concrete, painted steel with wear; no downloaded textures |
| Ambient occlusion | baked per vertex or in a small atlas in Blender, plus contact darkness under modules |
| Soft directional shadows | one cold moon light, wide soft edge |
| Subsurface scattering | canvas tent and fog-lit tarps: light comes through the cloth, wrap lighting plus thickness |
| Planar reflection | the black water and wet deck |
| Water caustics | light from the slipway on the rock and hull at the water line |
| Fresnel rim | every module and figure, so they read against black |
| Volumetric fog | low layer with height falloff and noise; lamps have real cones in it |
| Bloom, ACES | in the compositor: bloom only from emissive things; fitted ACES curve as the last step |

Quality follows the tiers in `worlds/film/quality.ts`: phones keep the composition, normal maps, fog and rim, and lose
reflection resolution, caustic layers and shadow samples. Budgets: median frame at most 6 ms on the RTX 4060 at 1440x900,
p95 at most 12 ms, no new download over 1.5 MB for the first screen, and first script stays under 130 kB gzip.

`HQScene`, `HQState` and `layout.ts` keep their exports: the portal uses the same scene (nine modules that can be
selected, open and show their agents, labels, tools, conduits, dawn).

## The words

The word is there to be read. On a wide screen it is at most 62% of the window's width and 24% of its height, and it
stands above and behind the object so that no letter is covered for more than a quarter of its height at the moment it is
read. On a phone it is at most 86% wide, one line where the word allows it. It arrives letter by letter out of the
dark and is lit by the same searching beam. Always readable: contrast of the lit letter to its surroundings at least 3:1.

## Opening a service page

One continuous movement: the camera pushes into the object while the rest goes dark, the page's cover is already
loaded and appears at the same place and size as the object had, and the title moves to its new place. No sheet of
bright colour, no jump in scroll position, no white or empty frame, back button does the reverse. At most 900 ms, and
never slower than 300 ms after the tap for the first visible reaction. Without motion: a short fade.

## A section per department

### Rights

A person has a **role** for the company-wide things (inbox, forms, proposals, exports, users: unchanged) and a
**level per department** for everything inside a department.

| Level | May |
| --- | --- |
| (none) | sees name and colour on the map with a lock, nothing inside |
| `view` | reads the section |
| `edit` | view + board, files, department knowledge, draft of the site text, start assignments |
| `lead` | edit + approve or reject assignments, publish site text, edit the handbook |

- `owner` and `director` have `lead` everywhere, always. They hand out levels. Only `owner` changes roles.
- Switching agents on or off stays `manage-agents` (owner, director), and also needs access to the department.
- Migration: existing managers get `lead`, existing viewers `view`, on all nine, so nobody loses anything. A new person gets
  nothing until someone gives it.
- The server decides, always. No route may leak: departments, agents, team runs, department knowledge, board, files,
  events of a department, trading and the lab. No access gives 403; lists leave the item out.

### Contract

```jsonc
// GET /api/me  adds
"departments": {"ads": "lead", "books": "view"}            // only departments with a level
// GET /api/company  adds per department: "access": "view|edit|lead|null"; with null: key, name, accent, for_sale and access only
// GET /api/departments/{key}  adds: "access", "handbook": {"body": "markdown", "updated_at", "updated_by"},
//   "counts": {"board": 3, "files": 2, "knowledge": 5, "runs_review": 1}, "page": {"published_at", "has_draft"} | null
// PUT /api/departments/{key}/handbook {"body": max 20000}                              lead
// Board: one list, three columns
// GET    /api/departments/{key}/items                       -> {"data": [Item]}        view
// POST   /api/departments/{key}/items      {kind,title,body?,url?,status?} or multipart with file      edit
// PATCH  /api/departments/{key}/items/{id} {title?,body?,url?,status?,position?}       edit
// DELETE /api/departments/{key}/items/{id}                                             edit (soft delete, file kept 30 days)
// POST   /api/departments/{key}/items/{id}/restore                                     edit
// GET    /api/departments/{key}/items/{id}/file             -> attachment              view
Item = {"id","kind":"note|link|file","title","body","url","file":{"name","size","mime"}|null,"status":"idea|busy|done","position","created_by","updated_at"}
// Site text (all but trading's fixed status; see below)
// GET  /api/departments/{key}/page  -> {"draft": Text|null, "published": Text|null, "published_at", "published_by", "version"}   view
// PUT  /api/departments/{key}/page  {"text": Text}  saves the draft                     edit
// POST /api/departments/{key}/page/publish                                             lead
// POST /api/departments/{key}/page/revert   back to the text that came with the site    lead
Text = {"line","facts":[3],"intro","get":[3..8],"steps":[3]{"title","text"},"need":[1..8]}   // plain text, no HTML
// GET /api/public/departments/{key}/page -> {"data": Text|null}   no login, throttled, cacheable 60 s, published only
// Access
// GET /api/departments/{key}/access -> {"data":[{"user_id","name","role","level","fixed":bool}]}   owner, director (with e-mail)
// PUT /api/departments/{key}/access/{user} {"level":"view|edit|lead"|null}                          owner, director
// POST /api/users accepts "departments": {"ads":"edit"}
// Knowledge entries get "department": key|null. null = general, as today, by role. With a key: edit level.
// GET /api/knowledge?department=ads. Service: GET service/knowledge keeps giving general entries only;
//   ?department=ads adds that department's. The public chat never reads department knowledge.
```

- Not editable from the portal, because they are promises or law: status line, "wat we nooit doen", prices, the example,
  the trading disclaimer. The editor shows them with the reason.
- Files: private disk, at most 8 MB, pdf png jpg webp txt md csv xlsx docx, checked on content and not only on name, random
  stored name, always sent as attachment with `nosniff`.
- Every change writes an event (who, what, department), without file contents or text.
- The handbook starts from `api/resources/handbooks/<key>.md` (moved from `docs/services`, plus a new one for trading).
- The website shows built-in text, and replaces it when the public route gives a published one. Without an API (the GitHub
  Pages version) the built-in text stays.

### The section in the portal

`/portal/company/:key` becomes a small site of its own with tabs that are real addresses: **Overzicht** (what waits for you,
handbook), **Team**, **Opdrachten**, **Bord** (idea, busy, done; notes, links, files), **Kennis**, **Website** (edit, see the real
page next to it, publish), **Toegang**. Trading has **Desk** and **Lab** instead of Opdrachten. Buttons you may not use are
not there; the server still checks. The sidebar lists the departments you can open. The mobile app shows locked
departments with a lock and keeps working with the changed answers.

## Who changes what

| Part | Files |
| --- | --- |
| Base | `web/src/three/**`, `studio/base*.py`, `web/public/base/**`; in `Director.tsx` only `useCity` and the first `useFrame` |
| Film and site | `web/src/worlds/**` (rest of Director), `web/src/site/**`, `web/src/styles/tokens.css`, `web/index.html` |
| API and agents | `api/**`, `agents/**`, `docs/services` (move), `scripts/smoke.py`, `docs/api-contract.md` |
| Portal and app | `web/src/portal/**`, `web/src/PortalApp.tsx`, `web/src/styles/portal.css`, the demo data, `mobile/**` |
| Controller | git, loops in `web/public/worlds`, review, deploy |
