# Black Division design system (MASTER)

Built by hand from the ui-ux-pro-max data (rows "Financial Dashboard", "Smart Home/IoT Dashboard";
Python not available for the generator). Two surfaces share type and spacing, not colour.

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
