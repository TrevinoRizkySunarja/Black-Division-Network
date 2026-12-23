<p align="center">
  <img src="brand/banner-1500x500.png" alt="Black Division" width="100%">
</p>

<p align="center">
  <a href="https://github.com/TrevinoRizkySunarja/Black-Division-Network/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/TrevinoRizkySunarja/Black-Division-Network/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Laravel 13" src="https://img.shields.io/badge/Laravel-13-111?logo=laravel">
  <img alt="Python 3.12+" src="https://img.shields.io/badge/Python-3.12%2B-111?logo=python">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-111?logo=react">
  <img alt="Expo" src="https://img.shields.io/badge/Expo-SDK%2058-111?logo=expo">
</p>

# Black Division

A team of three AI agents that runs customer service for a small business. The chatbot answers from the
business's own knowledge base, hands anything risky to a person, and nothing goes out by email until the
owner approves it, from the web portal or from a phone. At 07:00 the owner gets a one-page report.

## What it does

- **Chat widget** for the business website. Answers questions from the knowledge base. Every number in an
  answer (price, time, percentage) must appear in the source text, or the bot hands the chat to a person.
- **Handoff** with a short form (name, email, consent). The owner's approved reply shows up in the chat and
  arrives by email.
- **Contact form** with consent and a 90-day retention period. Each message becomes a drafted reply waiting
  for approval.
- **Approval inbox** in the portal and in the app. Double approval is blocked, so a mail never goes out twice.
- **Roles**: viewer, manager, director, owner. See [Roles](#roles).
- **Morning report** at 07:00 (Europe/Amsterdam), or on demand.
- **FAQ suggestions**: a question that goes unanswered 3 times in 7 days becomes a draft FAQ entry for the owner.
- **Activity feed** that shows the agents talking to each other.
- **Company map** (Bedrijf): 8 departments with 41 agents. Each agent has one job, a written workflow, a status and
  an on/off switch. Ten of them run today: the three chat agents, the retention clean-up and the six paper trading
  agents. The other 31 have a written workflow only, and the map says so.
- **Paper trading desk**: six agents practise on BTC and ETH in euros with 10,000 euro of fake money and public
  market data. Fees and spread are counted, and Risk can block every new trade. It is an experiment on paper: it
  places no real orders, and nothing it shows is advice.
- **Dark "night operations" theme** with a light mode toggle, bottom right.

## How it fits together

```mermaid
flowchart LR
  V[Visitor] -->|chat, contact form| W[web/ demo site + widget]
  O[Owner] -->|portal| W
  O -->|phone| M[mobile/ Expo app]
  W --> A[api/ Laravel: data, auth, roles, approvals]
  M --> A
  A <-->|HTTP + service token| AG
  subgraph AG[agents/ FastAPI: customer department]
    T[Tracker] <-->|bus| C[Commander]
    P[Predictor] <-->|bus| C
  end
  AG -->|optional| L[Claude API]
  AG -->|paper desk: public prices and headlines| K[Kraken public API, RSS]
```

| Folder | Stack | Job |
|---|---|---|
| `api/` | Laravel 13, Sanctum, Pest | Owns all data. Public chat/contact endpoints, owner API, roles, approvals, report, retention, company register, paper trading ledger |
| `agents/` | Python 3.12+, FastAPI, BM25, Anthropic SDK | Tracker logs and spots repeats, Predictor scores risk and confidence, Commander answers, hands off or proposes. Also runs the paper trading desk |
| `web/` | React 19, Vite, Tailwind, Vitest | Black Division's own website with the chat widget and contact form, the embeddable `widget.js` for client sites, and the owner portal |
| `mobile/` | Expo SDK 58, expo-router, Jest | Owner app: approvals, morning report, activity |
| `docs/` | | [API contract](docs/api-contract.md), [architecture](docs/architecture.md), [security](docs/security.md), [privacy](docs/privacy.md), [business model canvas](docs/business-model-canvas.md), design spec and plan |
| `brand/` | | Logo, profile photo, banner |

## Quick start (Windows)

Needs [Herd](https://herd.laravel.com) (PHP 8.4 + Composer), Python 3.12 or newer and Node 24.

```powershell
# 1. API
cd api
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate --seed          # owner@example.test / password, local only: change before going live
php artisan serve --host=0.0.0.0    # http://127.0.0.1:8000
```

Set `BD_WIDGET_KEY` and `BD_SERVICE_TOKEN` in `api/.env` to long random values first.

`migrate --seed` also writes the company register. After pulling a new version, run
`php artisan migrate` and `php artisan blackdivision:sync-company`; the sync keeps edited workflows and switches.

```powershell
# 2. Agents (new terminal)
cd agents
python -m venv .venv
.venv\Scripts\pip install -e ".[dev]"
copy .env.example .env               # SERVICE_TOKEN = BD_SERVICE_TOKEN from api/.env
.venv\Scripts\uvicorn blackdivision.app:create_app --factory --port 8100
```

```powershell
# 3. Web (new terminal)
cd web
npm install
copy .env.example .env               # VITE_WIDGET_KEY = BD_WIDGET_KEY from api/.env
npm run dev                          # http://localhost:5173 (site) and /portal
```

```powershell
# 4. Morning report scheduler (optional, new terminal)
cd api
php artisan schedule:work
```

**Phone app:** in `mobile/.env` set `EXPO_PUBLIC_API_URL` to your PC's LAN IP (`ipconfig`), then
`npm install` and `npx expo start`, and scan the QR code with Expo Go on the same Wi-Fi.

**Paper trading desk:** set `TRADING_ENABLED=true` in `agents/.env` and restart the agents service. It reads public
Kraken prices and two RSS feeds. There is no account or API key to fill in. With `false` the desk stays off and the
page shows the last known account.

**Real AI answers:** the agents run on a free offline stand-in model by default (`LLM_PROVIDER=fake`). For
Claude, run `ant auth login` (or set `ANTHROPIC_API_KEY`) and set `LLM_PROVIDER=anthropic` in `agents/.env`.
The default model is `claude-opus-5-5`; `claude-haiku-5-5` is cheaper. Calls are capped at 500 per day.

## Roles

| Role | Can |
|---|---|
| Viewer | Read everything: inbox, chats, forms, knowledge base, reports, activity |
| Manager | Viewer + approve or reject actions, edit the knowledge base |
| Director | Manager + generate reports, export data, switch agents on or off, edit workflows, reset the paper account |
| Owner | Director + manage the team and roles |

New accounts start as viewer. The last owner cannot be demoted. The API enforces every rule; the portal and
app only hide what a role cannot use.

## Tests

| Part | Command | Tests |
|---|---|---|
| API | `cd api; ./vendor/bin/pest` | 247 |
| Agents | `cd agents; .venv\Scripts\pytest` | 52 |
| Web | `cd web; npx vitest run` | 24 |
| Mobile | `cd mobile; npx jest` | 7 |

All tests run offline. No test calls the Claude API or sends mail. CI runs all four suites plus
`composer audit`, `npm audit` and `pip-audit` on every push.
The release process (OTAP stages, smoke test, acceptance and production checklists) is in
[docs/otap.md](docs/otap.md).

## Safety rules built in

- Nothing reaches a customer by email without an owner, manager or director approving it.
- The chatbot only answers from the knowledge base and never states a number that is not in it.
- Refunds, complaints, legal questions, personal data and requests for a human always go to a person.
- The chatbot reads only FAQ, pricing and policy entries, never SOPs, brand voice or contracts.
- Trading is paper only: no broker, no exchange keys and no order endpoint.
- The agents that keep the chat, the trading limits and the retention clean-up working cannot be switched off.
- Mail uses the `log` driver until you configure SMTP.
- OWASP Top 10 mapping with proof per item: [docs/security.md](docs/security.md).

## Roadmap

Planned as separate modules, each with its own design first:

- The workflows that are written but not running yet, one department at a time. Contracts and documents come first.
- Books for Amazon KDP, following KDP's content and AI-disclosure rules.
- Image and video pipeline on existing models and APIs.
- Dropshipping and e-commerce flows.
- Idea generation, a data-analyst agent, an upkeep agent and an engineering agent team.
- Hub board with live KPIs, kanban columns, charts and progress rings.
- Contract and template library (PDF/DOCX), a shared form inbox, Excel export and import.

## Licence

All rights reserved, until a licence is chosen. "Black Division" is a working brand name of the owner's
sole proprietorship.
