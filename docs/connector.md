# Connector runbook (`apps/connector`)

What Philip needs to deploy, watch and repair `https://mcp.studium-autopilot.de` (Cloudflare, EU jurisdiction). The alert mails
link here. The design is in the code and its tests.

## Creation Gates (`App Attest`, `Android Key`, `open`, `invite`)
- **`app-attest` (iOS/iPadOS):** switched on by Worker secret `APP_ATTEST_APP_ID`.
- **`android-key` (Android):** switched on by `ANDROID_KEY_APP`; check live App Attest p99 CPU against 10 ms before enabling. The chain holds OS, patch, boot, package and serials (no IMEI or device serial) and is never stored.
- **`open` (proof of work, `LINK_OPEN`):** never mints `attested` relay spaces.
- **`invite` (`INVITE` secret):** **never embedded in app builds** (deploy e2e, Philip and invited testers only).

## Store and Files
- D1 blobs are stored as base64 text: D1 returns BLOBs as JS number arrays, which costs CPU.
- **R2 free tier (10 GB / 1 M Class A / 10 M Class B):** what the server counts stays within it, so R2 doesn't bill unless deletes fail and copies pile up before the sweep or the lifecycle rule takes them: 2,000 links × (3 MB text pack + 1 MB card pack) = 8 GB + ≤ 80 MB file copies counted in D1 + 0.9 GB reserved for the sync relay = 8.98 GB (a copy R2 failed to delete stops counting, raises an alert and stays until the hourly sweep or the `file/` lifecycle rule takes it); ≤ 620,000 text and card packs (20,000 a UTC day for everyone, `r2_writes`) + 93,000 file + 248,000 relay = 961,000 Class A writes / 31 d; ≤ 300,000 Class B reads / UTC day (`r2_reads` budget shared by the text and card tools and `get_document`; 465,000 / 31 d for relay). The bucket must stay Standard class.
- **Deletion:** the hourly sweep lists at most three pages a run and only after the expired rows went, so it is no guarantee by itself. The backstop is the R2 lifecycle rule `wrangler r2 bucket lifecycle add studium-autopilot-texts files-day file/ --expire-days 1` (Philip's OK), which also covers rolling the Worker back past Files.
- **Packs without a link:** a Worker rolled back to before `0013_cards.sql` deletes a link's text and its row, but not its `cards/<link id>`. The daily janitor therefore deletes every pack in R2 whose link is gone (`strayPacks` in its log line), so after such a rollback the cards of links deleted meanwhile stay until the night after the newer Worker is back. If it is not coming back, delete the objects under `cards/` by hand (Philip's OK): no older Worker reads them.
- **Push (`apps/connector/src/push/`):** a wake carries only the request's id and who asks, never a title, document, course or page.

- **Card changes and new decks travel as Lernplan changes** (`plan_inbox`), not in an inbox of their own: every kind applies in the order it was sent, once, with the same undo. The larger queue (`CARD_QUEUE`) is only for apps that announce `CARDS_HEADER`: an app before it reads a longer list, or a change it doesn't know, as a broken answer, so an older build put over a newer one is not shown a change with cards (it would delete it unapplied).
- **A chapter list (`add_chapter_list`) is announced by the snapshot, not by a header:** an app that takes one names the modules without chapters in it (`plan.without`, from consent 9), so the tool queues a list only for a module the app itself said lacks one, and an older app's snapshot answers `not_available`. An assistant never replaces chapters: the app keeps a list that is there by then, and Rückgängig keeps one the student worked in. A Worker from before it ignores the field. To check after a deploy: with an app below consent 9 the tool answers `not_available`; with one at consent 9 (up to 30 minutes after agreeing, `UPLOAD_EVERY_MS`) it answers `queued` for a module in study_plan's `without_chapters` and `has chapters already` for any other; tick a chapter of the new list in the app, then Rückgängig: the list stays.
- **Everyone's pack uploads count only when one is stored** (`r2_writes`, in the claim's transaction): counted before the link's own limits, one link asking in a loop closed the uploads for all.

## Limits, Deletion and Janitor
- **2,000 links** (Philip, 23.11.: fewer places are fine if they make room for the cards; the Worker stays on the free plan): at every cap a link takes 190 KB of D1 (snapshot 88, ten changes 81, deck 12, six grants 4, measured in SQLite with base64 and page overhead), so all of them 380 MB, under the 400 MB where nothing new is stored and D1's 500 MB.
- **Answers up to 40,000 bytes:** Claude Code takes 25,000 tokens and saves longer ones to a file the agent may not read; German text and JSON take about three bytes a token. What bounds an answer besides is the free plan's 10 ms of CPU: cleaning 32,000 characters of page text takes about half of it, so measure `cleanAgentText` before raising it. No rule in it may look for an end again from every opening: a slide of nothing but `[a](` took seconds.
- **A Staatsexamen counts `proofs`:** `study_progress` gives the Leistungen in `proofs` where other programmes have `ects`, with a note that the total is the app's own count.
- **Medicine, dentistry and pharmacy:** their state exams are milestones of the kinds `stateExamApplication` and `stateExamLatest`, with the exam's short name in `part`.
- **Medicine and dentistry:** their timetable and the faculty's exam dates are in portals the app doesn't read, so `overview`, `timetable` and `dates` carry a note naming them: an empty day isn't a free one.
- **Pharmacy:** its timetable comes from Alma like everyone's, so no such note. Most of its files are in Moodle; `documents` lists only ILIAS and doesn't say so.
- **Unauthenticated writes:** 0 rows on every invalid or unknown request; 3 on a valid `/register`; 7–9 on a valid `POST /v1/link`; 4 on a valid code, token or wait finish. 30,000 rows a day are reserved for the sync relay.
- **Janitor crons:** 13 D1 queries daily, 4 hourly (a 50-query cron budget shared with the relay: `docs/relay.md`). D1 Time Travel keeps 7 days; pairing codes expire in 10 min and are deleted within 70 min.
- Maintainer override of the 6 grants per link: `UPDATE links SET max_grants = 10 WHERE id = '<id>'` (max 10, never via API).

## Running locally and Deploying
`src/dev.ts` (`wrangler dev --env dev`) adds demo data and `Bearer dev`.
```
pnpm --filter @studium-autopilot/connector-worker run migrate:local
pnpm --filter @studium-autopilot/connector-worker run dev               # http://127.0.0.1:8787
E2E_STEP=pair E2E_STATE=<file> pnpm --filter @studium-autopilot/connector-worker run e2e   # then deck, plan, cards, revoke
```
Delete `apps/connector/.wrangler` afterwards. Node lacks workerd's hang and binding checks, hence `workerdSmoke.test.ts`.

### Deploy (`apps/connector/scripts/deploy-phase3.sh`, `rollback-phase3.sh`)
- **Needs Philip's OK.** Run from Git Bash with wrangler logged in via OAuth, in the background (60+ min: zone, certificate and analytics waits). `--dry-run` first. Needs a clean committed tree for connector, packages and lock, and additive-only migrations (old Workers run on the new schema during a rollback).
- **Address:** one canonical address, so workers.dev and preview URLs stay off; step 0 checks the workers.dev subdomain the 3 Cron Triggers need, step 3 verifies workers.dev and previews stay off.
- **Secrets:** `PEPPER` and `INVITE` go on stdin to `wrangler secret put` (never CLI args or logs); `INVITE` is also saved in `~/.studium-autopilot/connector-invite` (`--rotate-invite` if lost). `ALERT_TO`, `APP_ATTEST_APP_ID`, `ANDROID_KEY_APP`, `APPROVE_IN_APP`, `LINK_OPEN`, `CF_ANALYTICS_TOKEN`, `CF_ACCOUNT_ID`, `APNS_KEY`, `APNS_KEY_ID`, `APNS_APP_ID`, `FCM_SERVICE_ACCOUNT` are set by Philip as Worker secrets (never dashboard plain-text vars, which `wrangler deploy` wipes).
- **Rollback vs teardown:**
  - **Code rollback (keeps D1):** `cd apps/connector && npx wrangler rollback <version-id>` (Philip's OK; always pass `<id>` from `%LOCALAPPDATA%/studium-autopilot/connector-rollback-to`: non-TTY `wrangler rollback` auto-confirms, and a bare rollback after `secret put` rolls back to the same code). Delete `connector-rollback-to` if Philip keeps a deployed version after a non-final stop.
  - **Full teardown (deletes Worker + D1):** `rollback-phase3.sh --yes` (detaches the custom domain first via `cf-detach.mjs`, so no orphan DNS record remains; **never** for a code rollback).
- **Cleanup if killed mid-run:** kill stray `wrangler tail`/`dev`/`workerd`, `DELETE /v1/link` with the temp folder's `e2e-state.json`, remove the temp folder and `.wrangler`. Keep `%LOCALAPPDATA%/studium-autopilot/connector-e2e-links.txt` so step 6 can find leftover e2e links without touching real ones.
- **Step 7 (D1 measurements & health):** the write-count comparison (`d1 insights`) is advisory; a `size_after` that disagrees with `d1 info`, or is missing, stops the deploy so Philip can review before sharing the invite.
- **Post-deploy checks (read-only):** Workers Logs hold no request URLs, headers or bodies (invocation logs stay off); `/.well-known/*` if app IDs changed; a single custom domain with TLS certificate; the `ready` alert mail arrives within 1 hour; run `E2E_STEP=pair,deck,plan,cards,revoke` by hand if inbox code changed.

### Alerts (`ALERT_MAIL` → `ALERT_TO`)
Mails carry only kinds, counts, timestamps and known enum names, never tokens, codes, IPs or student text; `ALERT_TO` is never logged. A missing Monday `weekly` mail signals a broken channel. Relay findings join the cron check with a 30 s cap, so a hung relay never blocks connector alerts.
- **Channel setup (Philip, Cloudflare dashboard):** (1) onboard Email Routing on `studium-autopilot.de`; (2) add TXT `_dmarc` `v=DMARC1; p=none`; (3) add and verify the destination address; (4) `npx wrangler secret put ALERT_TO --env=""`; (5) deploy; (6) confirm the `ready` mail has `spf=pass`, `dkim=pass header.d=studium-autopilot.de`, `dmarc=pass`; (7) tighten `_dmarc` to `v=DMARC1; p=reject`.
