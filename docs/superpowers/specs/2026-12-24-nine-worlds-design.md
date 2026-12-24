# Nine worlds: immersive site, nine teams and a strategy lab. Design and contracts

Date: 2026-12-24. Status: decided by Trevino in answers on 2026-12-24. This file is the shared contract for the
swarm. If a task needs a contract to change, tell the controller; don't change it alone.

## What Trevino decided

- The company has nine parts. Eight are services for sale and fully worked out. **Trading is not for sale**: it is
  his own lab, on paper money, as accurate as research can make it.
- The nine parts replace the old eight departments everywhere: site, portal, app, register.
- Every part has a team of at least five that works as a group: Tracker, Predictor, Commander, Maker, Reflector.
- Dark base, with an own colour and light per world.
- The business e-mail address may be visible on the site.
- The site must be interactive and scroll like a film, on phones too. Not a picture strip on the right with
  hairlines next to it (that is how the current page looks on a wide screen).

## What the three example videos have in common (borrow the principle, never a name, logo, asset or layout)

1. The scene fills the whole window; text floats in it. You are inside a world, not looking at an illustration.
2. One hero object per world with giant type behind it; colour, light and floating parts change with it.
3. Transitions are events: a shape grows until it fills the screen and becomes the next scene; the camera flies
   through; text trails while scrolling fast.
4. A short branded opening with a flood of colour.
5. The scene answers the pointer: light follows it, objects tilt, you can drag or swipe to the next world.

## Storyboard

| Beat | Picture | Interaction |
| --- | --- | --- |
| 0 Opening, 1.5 s | Black. The emblem is drawn as a line of light, then a flood of signal green opens the page | Skippable; once per visit |
| 1 The city at night | The existing headquarters, full screen, slow drift. Title over it | Pointer moves the light; scroll starts the flight |
| 2 Portal | The camera dives into the core; its light fills the screen and is the first world | Scroll-driven, reversible |
| 3–11 The nine worlds | Per world three beats: **arrival** (hero object, giant word behind it, one line), **inside** (the object opens, three facts float beside it), **the team** (five lights, Tracker to Reflector, pass a job around the object). Then the exit: the object's own shape becomes the wipe to the next | Drag or swipe turns the object; arrow keys and the dock jump between worlds; "Ga naar binnen" opens the world's page |
| 12 One team | The five roles, explained once: how a job goes round and where the owner says yes | Tap a role to see its part |
| 13 Contact | The city at dawn, planner, form, e-mail address | Existing components |

The dock is a small bar at the bottom centre with nine coloured dots and the current name. No side rail, no split
layout with a picture column, no hairlines between blocks.

**World page** (`/diensten/:key`): the same object flies to the top of the page, then the in-depth content: what
you get, how it works in steps with a picture per step, the team of five, an example result (labelled
"Voorbeeld"), what we need from you, what it never does, status, and the way to contact.

## The nine worlds

Order on the site. `key` is the department key everywhere.

| key | Name (nl) | Giant word | Accent | Second light | Hero object | Floating parts |
| --- | --- | --- | --- | --- | --- | --- |
| `chatbots` | AI-chatbots | ANTWOORD | `#A6CF6A` | `#E9F5D2` | Glass speech form with a light core that thinks | small glass bubbles |
| `software` | Software en apps | BOUWEN | `#5B9DFF` | `#C9DEFF` | A phone and a screen pulled apart into layers | key caps, code slabs |
| `growth` | Research, marketing en sales | VINDEN | `#FF8A4C` | `#FFD9BF` | A machined lens with rings that focuses scattered points into one beam | cards, pins |
| `admin` | Administratie | OP ORDE | `#E3D6B4` | `#FFFFFF` | Loose paper flying through a gate and landing as one exact stack | sheets, clips |
| `ads` | Advertising | GEZIEN | `#FF4D6D` | `#FFC2CC` | A heavy metal megaphone whose horn throws light | posters, frames |
| `faceless` | Faceless media | ZONDER GEZICHT | `#9B7BFF` | `#DDD2FF` | A smooth bust without a face in a ring light | film frames, play marks |
| `data` | Data-analyse en data science | INZICHT | `#63D8E6` | `#E2FBFF` | A landscape of columns that rises out of a cloud of points | points, small columns |
| `books` | Boekverkoop | UITGEVEN | `#F2B04A` | `#FFE7BD` | A book that opens while its pages take off | pages |
| `trading` | Trading (papier) | BEWIJS | `#3DDC97` | `#FF6B5E` | A canyon of candles | candles, price lines |

Status words on the site: `chatbots` "Draait". The other seven services: "Nieuw: we nemen de eerste opdrachten
aan". `trading`: "Eigen lab, niet te koop. Papier, geen echt geld, geen advies".

## Teams

Every department has these five, with the same meaning everywhere:

| Role | Slug | Does |
| --- | --- | --- |
| Tracker | `<key>_tracker` | Collects what is known: the assignment, the knowledge base, earlier work. Names what is missing. |
| Predictor | `<key>_predictor` | Weighs it: what will work, what can go wrong, how sure we are. |
| Commander | `<key>_commander` | Decides the plan and the limits. |
| Maker | `<key>_maker` | Makes the result. |
| Reflector | `<key>_reflector` | Checks the result against assignment, plan and limits. Approves, or sends it back once with reasons. |

- Exception: `chatbots` keeps the existing slugs `tracker`, `predictor`, `commander` (they run the live chat;
  `actions.proposed_by` and events depend on them), plus `chatbots_maker` and `chatbots_reflector`.
- Specialists on top: `trading` keeps `entry`, `scalper`, `hedge`, `risk`, `exit`, `news`; `admin` keeps
  `archivist`. Total: 45 + 7 = 52 agents. Locked as before: tracker, predictor, commander, risk, news, archivist.
- `agents.role`: `tracker | predictor | commander | maker | reflector | specialist`.
- The old departments and agents are archived (`archived_at`), never deleted, and hidden from every list. Useful
  parts of their workflows move into the new ones.

### A team run (what a client assignment looks like inside)

Owner writes an assignment in the portal or app → Tracker → Predictor → Commander → Maker → Reflector → (at most
one revision by the Maker) → the result waits for approval. Nothing is sent or published by a run; it makes a
draft. Trading has no team runs: its team works in the desk and the lab.

- The team works from the assignment and the knowledge base only. It has no web access, and says what it could not
  check instead of filling it in.
- Each department adds its own limits, for example: `books` follows the store's rules on AI-made content and its
  disclosure; `ads` and `faceless` make no claims without a source, use no real person's face or voice, and label AI
  media where that is required; `admin` gives no tax advice; `growth` contacts nobody.

**Laravel** (tables `team_runs`, `team_steps`)

```jsonc
// POST /api/team-runs  (ability "run-teams": manager, director, owner; throttle 10/hour)
{"department": "ads", "title": "...", "brief": "... max 4000"}          // 201 {"data": Run}
// GET /api/team-runs?department=ads&page=1  ·  GET /api/team-runs/{uuid}
Run = {"uuid": "...", "department": "ads", "title": "...", "brief": "...", "status": "queued|running|review|approved|rejected|failed",
       "result": "markdown|null", "error": "string|null", "created_at": "...", "finished_at": null,
       "steps": [{"position": 1, "role": "tracker", "agent": "ads_tracker", "status": "waiting|running|done|failed", "output": "markdown|null",
                  "verdict": null, "started_at": null, "finished_at": null}]}   // "verdict": "approved|revise" on reflector steps; list view leaves out steps and result
// POST /api/team-runs/{uuid}/approve  ·  /reject {"reason": "..."}     (ability approve-actions; 409 unless status is review)
// Service (X-Service-Token), called by Python:
// PUT /api/service/team-runs/{uuid}/steps/{position}  {"role","agent","status","output","verdict"}
// PUT /api/service/team-runs/{uuid}                   {"status": "running|review|failed", "result", "error"}
```

A queued job posts `{"run_id": uuid, "department", "title", "brief", "workflows": {"tracker": "...", ...}}` to
`POST /v1/team-runs` on the agents service, which answers 202 and works in the background. A run that hears nothing
for 15 minutes becomes `failed`. If one of the five agents is switched off, the POST by the owner gives 422.

## Company contract (changed)

`GET /api/company`: nine departments in site order; `departments[].accent` (hex) and `departments[].for_sale` (bool)
added; `claude.agents_total` 52. `GET /api/departments/{key}`: agents ordered tracker, predictor, commander, maker,
reflector, then specialists; each agent has `role`. Everything else unchanged.

## Strategy lab (trading, paper only)

Goal: the most honest answer to "would this have worked, and how sure are we?". It never says that something will
make a profit.

- **Data:** Kraken public OHLC, 720 candles each of 1 h, 4 h and 1 day (30 days, 4 months, 2 years), BTC/EUR and
  ETH/EUR, plus the cached 1-minute history when present. Same network guard.
- **Strategies:** EMA trend, Donchian breakout, time-series momentum, RSI pullback, Bollinger reversion, and the
  current desk Entry rule. Benchmark: buy and hold. Long and flat, plus a long/short variant labelled as simulated.
- **Costs:** fee 0.25% per side and half the spread on every fill. Entry on the next candle's open, never on the
  close that gave the signal.
- **Walk-forward:** choose parameters on a training window, trade the next unseen window, roll on. Only unseen
  windows count in the result.
- **Evidence:** net return, benchmark return, maximum drawdown, trades, win rate, profit factor, Sharpe, a block
  bootstrap 90% interval for the average trade, and a correction for the number of combinations tried.
- **Verdict**, fixed rules: `none` (interval includes zero, or fewer than 30 unseen trades), `weak` (interval above
  zero but not after the correction, or not better than the benchmark after risk), `strong_so_far` (above zero
  after the correction, better than the benchmark after risk, in both halves of the test).
  Dutch labels: "Geen bewijs", "Zwak bewijs", "Tot nu toe sterk bewijs".

```jsonc
// Service: PUT /api/service/trading/lab  {"made_at", "results": [Result]}   (replaces the previous set) at most 100 results (72 today)
// Owner:   GET /api/trading/lab  {"made_at", "disclaimer", "results": [Result without candles, trades, equity]}
//          GET /api/trading/lab/{id}  (full Result)
Result = {"id": "ema_trend:BTC-EUR:1d:long", "strategy": "ema_trend", "name": "EMA-trend", "rule": "one Dutch sentence", "pair": "BTC/EUR",
  "timeframe": "1h|4h|1d", "side": "long|long_short", "from", "to", "params": {"fast": 20, "slow": 50}, "combinations": 24,
  "net_return": 0.031, "benchmark_return": 0.12, "max_drawdown": 0.08, "benchmark_drawdown": 0.3, "trades": 41, "win_rate": 0.39,
  "profit_factor": 1.1, "sharpe": 0.4, "mean_trade": 0.0011, "interval": [-0.004, 0.006], "verdict": "none|weak|strong_so_far", "why": "one Dutch sentence",
  "candles": [[ts, o, h, l, c]],            // the last 300 of the test
  "trades_list": [{"side", "in_ts", "in_price", "out_ts", "out_price", "net"}],   // those inside the candles
  "equity": [[ts, strategy, benchmark]]}    // at most 400 points, both start at 1
```

## Site contracts (between studio, engine and content)

```ts
// web/src/worlds/worlds.ts  (owner: engine; already in place, don't change the shape)
export type WorldKey = 'chatbots'|'software'|'growth'|'admin'|'ads'|'faceless'|'data'|'books'|'trading'
export type World = { key: WorldKey; name: string; word: string; accent: string; light: string; forSale: boolean }
export const WORLDS: World[]            // site order
// web/src/worlds/content.ts  (owner: content)
export type Step = { title: string; text: string; image: 1|2|3 }
export type WorldContent = { line: string; status: string; facts: [string, string, string]; intro: string; get: string[]; steps: [Step, Step, Step];
  team: Record<Role, string>; example: { title: string; body: string }; need: string[]; never: string[] }
export const CONTENT: Record<WorldKey, WorldContent>
```

Studio output, per world key:

- `web/public/worlds/<key>/hero.glb`, at most 700 KB, Draco compressed. Origin at the centre, fits a sphere of
  radius 1, Y up, faces +Z. Node names: `hero` (always visible), `open_1` to `open_4` (parts that move outward in the
  inside beat, each with its origin at its own centre), `float_1` to `float_3` (three small parts to scatter).
  Materials named `body`, `accent`, `light`, `glass`: the engine may replace them.
- `web/public/worlds/<key>/cover.webp` 1920×1080, `cover-phone.webp` 1080×1620, `step-1.webp` to `step-3.webp`
  1600×1000. At most 220 KB each. No text, no logos, no real people in the pictures.
- `web/public/worlds/<key>/loop.mp4` (H.264, 1280×720, 4 to 6 s, seamless, no sound, at most 1.2 MB): a slow camera
  move around the object. Used on the world page.
- The source scripts live in `studio/` and rebuild everything with one command.

## Rules for the site

- One full-window canvas behind the page. Native scroll stays the clock: works with wheel, touch, keys, and
  backwards. No scroll-jacking.
- Phones get the same film in portrait framing, not a reduced version.
- `prefers-reduced-motion`: the covers as stills with simple fades and a clear choice "Met beweging bekijken" at the
  top; the choice is remembered. (Trevino's own Windows asks for reduced motion.)
- Quality adapts: measure frame time, then lower pixel ratio, effects and particles. Load the current world and its
  neighbours only. First view under 300 KB of script before the 3D chunk.
- Everything is reachable and readable without 3D: real headings, real links, keyboard, 44 px targets, WCAG AA.
- No invented clients, reviews, numbers or results. Examples say "Voorbeeld". Prices only for chatbots, as now;
  the others say "Prijs na kennismaking".
- Static build (`VITE_STATIC_DEMO=1`): nothing claims to be sent or live.
- E-mail address: shown on the contact beat and in the footer, put together in the browser, from the build variable
  `VITE_CONTACT_EMAIL`, which the Pages workflow sets. Trevino knows the address is public this way. A build
  without the variable shows only the form.

## Anti-goals

- Trading shown as a service, a signal or advice, or with a paper profit as a selling point.
- A look that could be mistaken for one of the example sites.
- A page that only works on a fast desktop.
- Agents that say they did something (searched, sent, published) that the software can't do.
