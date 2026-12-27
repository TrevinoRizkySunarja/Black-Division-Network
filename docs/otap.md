# OTAP: from idea to production

Four stages. Every change walks through all of them, in order.

| Stage | Where | Enter when | Exit when |
|---|---|---|---|
| **O**ntwikkeling (development) | Feature branch, local servers | You start a change | All four suites pass locally. New behaviour has a test that failed first. |
| **T**est | GitHub Actions on every push and pull request | You push the branch | Every CI job is green: api, agents, web, mobile and smoke. |
| **A**cceptatie (acceptance) | Your machine, production-like settings | CI is green | The acceptance checklist below is done. Every finding is fixed test-first and CI is green again. |
| **P**roductie (production) | `main`, the live server | Stages T and A passed | The release checklist below is done and the live site works. |

## Who does what

- **Developer (or agent):** builds on a feature branch, writes tests first, keeps the suites green.
- **CI:** runs the suites, type-checks, builds, audits and the smoke test. A red job blocks the merge.
- **Owner (Trevino):** runs the acceptance checklist and decides when a change goes live.
- **Release:** only the owner merges to `main` and deploys.

## Branch rules

1. Branch from `main`: `feat/...` or `fix/...`.
2. Push. CI must be green.
3. Run acceptance on the branch.
4. Fast-forward `main` to the branch (`git merge --ff-only`). No merge commits, no direct commits on `main`.
5. If the branch is behind `main`, rebase it, then go back to step 2.

## Test stage: what CI runs

- API: Pest tests and `composer audit`.
- Agents: pytest and `pip-audit`.
- Web: type-check, Vitest, both builds and `npm audit`.
- Mobile: type-check, Jest and `npm audit`.
- **Smoke:** boots the API on SQLite and the agents on the fake model with the trading loop off, writes the
  company register with `blackdivision:sync-company`, then runs `scripts/smoke.py` over HTTP (25 steps).

Run the smoke test yourself against local servers (API on 8000, a second API on 8001, agents on 8100):

```
python scripts/smoke.py --api http://127.0.0.1:8000
```

Set `BD_WIDGET_KEY` and `BD_SERVICE_TOKEN` in the shell first, with the values from `api/.env`. There are flags
too (`--widget-key`, `--service-token`), but a flag shows up in the process list.

It uses the demo owner (`owner@example.test`), which only exists outside production. Set
`SMOKE_OWNER_EMAIL` and `SMOKE_OWNER_PASSWORD` to use other credentials.

The smoke test changes data, so never point it at production:

- It resets the paper trading account. Open paper positions are closed and the totals start again.
- It books one made-up paper trade under the agent name `smoke`, which stays in the trade log.
- It switches one agent off and on again. If a step fails, the cleanup still puts the agent back.
- It publishes an example site text for one department that has no text of its own and reverts it, also when a step
  fails. Its example file is deleted from that board and is really gone after 30 days.
- The API allows 3 resets per hour and 5 logins per minute (a run needs 1 reset and 2 logins), so a fourth run
  within the hour fails on the reset step.

## Acceptance checklist

Use a production-like local setup: fresh database, `php artisan migrate:fresh --seed`, all servers running.

**Public site and chat**
- [ ] The site loads without console errors.
- [ ] Chat answers a knowledge-base question.
- [ ] Chat hands off a refund request and shows the handoff form.
- [ ] The handoff form submits.
- [ ] The contact form submits and shows a thank-you.

**Portal (log in as each role: viewer, manager, director, owner)**
- [ ] Login and logout work for every role.
- [ ] Each role sees only what it may use (viewer reads, manager approves, director reports and exports, owner manages the team).
- [ ] Inbox: approve a handoff with a text, the reply shows in the chat. Reject one with a reason.
- [ ] Forms inbox: filter, search, assign, change status.
- [ ] Hub: the numbers match what you just did. Charts and the board render.
- [ ] Exports: download each type, open it in Excel, check the Dutch headers and dates.
- [ ] Team and roles: add a user, change a role, remove a user. The last owner cannot be demoted.

**Bedrijf (company map)**
- [ ] The map shows 8 tools, 9 departments and the knowledge base. The numbers match the department pages.
- [ ] A department opens its agents, and an agent opens its workflow and recent events.
- [ ] As director: switch an agent off and on, and edit a workflow. The change shows in the activity feed.
- [ ] A locked agent (Tracker, Predictor, Commander, Risk, News, Archivist) cannot be switched off.
- [ ] A new viewer without levels sees nine locked departments. With view on one, only that one opens, without edit buttons.
- [ ] With edit: add a note and a file of about 7 MB, download it, save a draft text. Publishing is not possible.
- [ ] With lead: publish the text, see it on the site within a minute, and go back to the original.
- [ ] Run `php artisan blackdivision:sync-company` again: the edited workflow and the switches stay as they were.
- [ ] Ask the chatbot about something that is only in an SOP or a contract entry. It must not answer from it.

**Trading (paper only, no real money, not advice)**

Set `TRADING_ENABLED=true` in `agents/.env`, restart the agents service and let it run for 10 minutes.
- [ ] `/health` on the agents service reports the trading loop as running.
- [ ] The page and the morning report section show "Papier, geen echt geld, geen advies".
- [ ] News state, Risk meter and equity points appear. No trades in 10 minutes is normal: most minutes have no signal.
- [ ] The agents log shows calls to `api.kraken.com/0/public/` and the configured RSS feeds, and to no other market or news host.
- [ ] Stop the agents service for more than 10 minutes. News and Risk become empty instead of showing old values.
- [ ] Reset asks for confirmation and brings the account back to 10,000. Only director and owner can do it.
- [ ] After a closed trade, the P&L is lower than the price move alone: both fees are taken off.
- [ ] Trading > Pilot: start it, wait one round (up to 5 minutes); it says in one sentence what it does. Stop it.
- [ ] Trading > Pilot > Proefritten: a trial run ends as "klaar" within a minute or two and its report opens.
- [ ] Trading > Tests: a test ends as "klaar"; print and copy work.
- [ ] Trading > Leren: a lesson, a candle, a strategy and an assignment open; a video loads only after a click.
- [ ] With only view rights on Trading there are no start, stop or settings buttons.

**Look and feel**
- [ ] Light and dark mode on every page.
- [ ] 390 px wide: no horizontal scroll, all buttons reachable.
- [ ] 1440 px wide: layout holds.

**Android app (emulator, Expo Go)**

Start the emulator and the API on port 8000. Forward the Metro and API ports to the emulator, so the app reaches both on `localhost`:

```
adb reverse tcp:8081 tcp:8081
adb reverse tcp:8000 tcp:8000
```

Put `EXPO_PUBLIC_API_URL=http://localhost:8000` in `mobile/.env`, then:

```
cd mobile
npx expo start --android
```

Expo Go must match the project's SDK (58). If the emulator has an older Expo Go, `npx expo start --android` offers to install the right version; say yes. An older Expo Go shows "Project is incompatible with this version of Expo Go" or "Failed to download remote update". The grey gear button Expo Go draws over the app is its own developer menu, not part of the app; drag it aside if it covers a button.

- [ ] Login.
- [ ] Hub shows the numbers.
- [ ] Inbox: approve an action.
- [ ] Forms: assign an item.
- [ ] Report opens, and "Nu genereren" adds today's report.
- [ ] Activity shows the latest events.
- [ ] Bedrijf and Trading open. Switches show only for director and owner.
- [ ] The sun/moon button switches light and dark mode on every screen.
- [ ] Logout returns to the login screen.

## Production release checklist

Before the release:
- [ ] A database backup exists and you restored it once to prove it works.
- [ ] A rollback plan is written down: the previous commit, the backup, and how to put both back.

Environment:
- [ ] `APP_ENV=production` and `APP_DEBUG=false`.
- [ ] `BD_WIDGET_KEY`, `BD_SERVICE_TOKEN` and `SERVICE_TOKEN` are random and at least 32 characters. The API refuses to start with placeholders.
- [ ] `BD_ALLOWED_ORIGINS` lists only the real site origins.
- [ ] `APP_URL` and `SANCTUM_STATEFUL_DOMAINS` match the live domain.
- [ ] HTTPS is on and HTTP redirects to it.
- [ ] SMTP is configured (`MAIL_MAILER`, host, credentials, from address). Send a test mail.
- [ ] `LLM_PROVIDER=anthropic` with a real key, if you want live answers.
- [ ] Uploads of 8 MB work: `upload_max_filesize` 9M and `post_max_size` 10M (`api/public/.user.ini` does this for PHP-FPM;
      otherwise set it in `php.ini`), and the web server takes bodies of 10 MB (`client_max_body_size` in nginx).
- [ ] `storage/app/private/board` is in the backup, next to the database.
- [ ] The PHP extension `bcmath` is installed (`php -m`). The paper ledger needs it.
- [ ] `TRADING_ENABLED` in `agents/.env` is a deliberate choice: `true` runs the paper desk, `false` leaves it off. There are no exchange keys to set.

Deploy:
- [ ] `composer install --no-dev --optimize-autoloader`
- [ ] `php artisan migrate --force`
- [ ] `php artisan blackdivision:sync-company` writes the departments, agents, tools and the paper account. Run it on every release. It keeps edited workflows and the on/off switches.
- [ ] `php artisan blackdivision:owner you@example.com` creates the first owner. The demo seeder is not run in production.
- [ ] `php artisan config:cache` and `php artisan route:cache`
- [ ] The scheduler runs (`php artisan schedule:work`, or cron every minute with `schedule:run`).
- [ ] A queue worker runs (`php artisan queue:work`).
- [ ] The agents service runs with exactly ONE worker (`uvicorn ... --workers 1`, the default). Every extra worker
      starts its own trading desk and doubles every paper trade. `/health` shows `trading: running` and a recent
      `trading_last_tick`.
- [ ] The agents service is running and `/health` answers.

After the release:
- [ ] Log in, open the hub, send a test chat and a test contact form.
- [ ] Bedrijf shows 9 departments and 53 agents.
- [ ] Check `storage/logs/laravel.log` for errors.
- [ ] Take a fresh backup.

`migrate:rollback` on the department sections (`2026_12_26_100002`) removes boards, site texts and handbooks from the
database. Knowledge of a department is switched off first, because without its department the public chat would read it.
Uploaded files are not deleted: they stay in `storage/app/private/board` under random names, and only the database backup
knows which is which.

If something is wrong, roll back: deploy the previous commit, restore the backup if a migration changed data, and note what happened.
