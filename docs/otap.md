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
- **Smoke:** boots the API on SQLite and the agents on the fake model, then runs `scripts/smoke.py` over HTTP.

Run the smoke test yourself against local servers (API on 8000, a second API on 8001, agents on 8100):

```
python scripts/smoke.py --api http://127.0.0.1:8000 --widget-key <BD_WIDGET_KEY>
```

It uses the demo owner (`owner@example.test`), which only exists outside production. Set
`SMOKE_OWNER_EMAIL` and `SMOKE_OWNER_PASSWORD` to use other credentials. Never point it at production.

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

Deploy:
- [ ] `composer install --no-dev --optimize-autoloader`
- [ ] `php artisan migrate --force`
- [ ] `php artisan blackdivision:owner you@example.com` creates the first owner. The demo seeder is not run in production.
- [ ] `php artisan config:cache` and `php artisan route:cache`
- [ ] The scheduler runs (`php artisan schedule:work`, or cron every minute with `schedule:run`).
- [ ] A queue worker runs (`php artisan queue:work`).
- [ ] The agents service is running and `/health` answers.

After the release:
- [ ] Log in, open the hub, send a test chat and a test contact form.
- [ ] Check `storage/logs/laravel.log` for errors.
- [ ] Take a fresh backup.

If something is wrong, roll back: deploy the previous commit, restore the backup if a migration changed data, and note what happened.
