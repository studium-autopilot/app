# Connector (`packages/core/src/agent`, `packages/connector`, `apps/connector`)

A remote MCP server that lets a student's AI assistant (Claude, ChatGPT, Claude Code, …) read what the app knows and propose flashcard decks, Lernplan changes and deck deletions, plus a public endpoint for central data and Mensa plans. It runs at `https://mcp.studium-autopilot.de` (Cloudflare, EU jurisdiction) and nowhere else. App-side rules: AGENTS.md rule 10 › AI connector.

## Trust boundaries
The server trusts nothing inside a sealed blob, and treats every string from ILIAS, central data, to-dos, Mensa and PDF text as untrusted data for the assistant. It is **not end to end for the connector** (the Worker holds K in memory for a request) but **end to end for the sync relay** (`docs/relay.md`: the server never gets S). The Cloudflare account owner (Philip, 2FA) can reach everything.

## Endpoints and HTTPS only (`apps/connector/src/https.ts`)
One canonical HTTPS address; what plain HTTP, other hosts and browsers (`Origin`) get is pinned by `apps/connector/src/https.test.ts` and `apps/connector/src/linkApi.test.ts`.

## Crypto and Store (`packages/connector`, `apps/connector`)
- Decks, plan changes, text packs and files seal directly under K, since `expo-crypto` has AES and SHA-256 but no HKDF.
- D1 blobs are stored as base64 text: D1 returns BLOBs as JS number arrays, which costs CPU.

## Inboxes (`send_flashcards`, `update_study_plan`, `delete_flashcards`)
Queued items never trigger push or local notifications.
- **`send_flashcards`:** never opens the snapshot. From consent 4, the app imports confirmed decks automatically with Rückgängig.
- **`update_study_plan`:** "from target grade" stays student-only. An immutable queue, not a merged row, so undone changes never reappear (`plan_inbox` is a rowid table to avoid overflow-page bloat). Each applied key uses the change's `sent` timestamp, so any later student edit wins.
- **`delete_flashcards`:** a header of its own (`studium-autopilot-deck-deletes: 1`) rather than a value of the plan's: a Worker rolled back past this change reads the plan's `1` as before, and the app's next call writes the column back to 1. No flag per change on the server, so no migration: an older build installed over one that announced it while a deletion waited shows it as unopened and deletes nothing. The app deletes each deck with its notes as the student's own Löschen does (tombstones: the cards' history stays) with 7-day Rückgängig, which brings deck and notes back; a deck the student changed after the deletion was sent stays.

## Document text (`search_documents`, `read_document`)
From consent 5 the app uploads a sealed text pack of downloaded ILIAS PDFs' page text, titles and folder paths, never the student's own files, mail or notes. Tool instructions avoid bare tool names (Claude Code prefixes MCP tool names).
- **R2 free tier (10 GB / 1 M Class A / 10 M Class B):** what the server counts stays within it, so R2 doesn't bill unless deletes fail and copies pile up before the sweep or the lifecycle rule takes them: 3,000 links × 3 MB = 9 GB text packs + ≤ 80 MB file copies counted in D1 + 0.9 GB reserved for the sync relay = 9.98 GB (a copy R2 failed to delete stops counting, raises an alert and stays until the hourly sweep or the `file/` lifecycle rule takes it); ≤ 558,000 text + 93,000 file + 248,000 relay = 899,000 Class A writes / 31 d; ≤ 300,000 Class B reads / UTC day (`r2_reads` budget shared by text tools and `get_document`; 465,000 / 31 d for relay). The bucket must stay Standard class.

## Files (`get_document`, `file/`, `app/fileApi.ts`, `d1Files.ts`)
Hands an assistant a downloaded ILIAS document's PDF or image (or selected pages) for figures, formulas, slide layouts and scans, while the phone stays the only ILIAS client.
- **Deletion:** the hourly sweep lists at most three pages a run and only after the expired rows went, so it is no guarantee by itself. The backstop is the R2 lifecycle rule `wrangler r2 bucket lifecycle add studium-autopilot-texts files-day file/ --expire-days 1` (Philip's OK), which also covers rolling the Worker back past Files.
- **Push (`apps/connector/src/push/`):** a wake carries only the request's id and who asks, never a title, document, course or page.

## OAuth, Pairing and App Approval
- **Clients:** ChatGPT's `private_key_jwt` is accepted as public (PKCE and the vendor's redirect carry the security). Clients from Dynamic Client Registration are labelled as unknown programs. Revocation deletes tokens and K at once and leaves a tombstone if the student hadn't acknowledged the grant yet.
- **Pairing & phishing defence:** no IP lock (campus NAT, shared claude.ai addresses). Maintainer override of the 3 grants per link: `UPDATE links SET max_grants = 10 WHERE id = '<id>'` (max 10, never via API). Every new grant asks "Neue Verbindung — warst du das?" in the app; tombstones surface even a phished grant that revoked itself.
- **Approving in the app (`/ki-bestaetigen`, switch `APPROVE_IN_APP=on`):** on a phone one tap opens the app and goes on to the wait page; on a computer the wait page shows a QR code. Each page works without its script. The wait page asks again by script, with a meta refresh only under `<noscript>`: opening the app's scheme cancels a pending meta refresh, so a page that relied on it never saw the app's answer (Philip, 11.12.). Residual: a student who taps Ja for a link or QR they didn't start, or a shoulder-surfer scanning the QR.

## Creation Gates (`App Attest`, `Android Key`, `open`, `invite`)
- **`app-attest` (iOS/iPadOS):** switched on by Worker secret `APP_ATTEST_APP_ID`.
- **`android-key` (Android):** switched on by `ANDROID_KEY_APP`; check live App Attest p99 CPU against 10 ms before enabling. The chain holds OS, patch, boot, package and serials (no IMEI or device serial) and is never stored.
- **`open` (proof of work, `LINK_OPEN`):** never mints `attested` relay spaces (`docs/relay.md` › Creating a space).
- **`invite` (`INVITE` secret):** **never embedded in app builds** (deploy e2e, Philip and invited testers only).

## The app side (`apps/mobile/src/services/connector/`)
- **Consent & secrets:** full consent before linking; a one-time "Neu:" notice upgrades existing links. The Keychain item `connector.link` (device-only) never enters snapshots, device values or logs; a fresh install deletes any orphaned link on the server.
- **HTTP:** `https://mcp.studium-autopilot.de/v1/` only, no cookies, no redirects; obeys 429 `retry-after`.
- **Inbox & cleanup:** decks are marked done before `DELETE`, so offline retries never re-offer them; plan changes apply in one transaction oldest-first, student edits winning. Deleting or leaving demo sends `DELETE /v1/link` (queued offline if needed); 401/404 forgets the link locally.

## Limits, Deletion and Janitor
- **Unauthenticated writes:** 0 rows on every invalid or unknown request; 3 on a valid `/register`; 7–9 on a valid `POST /v1/link`; 4 on a valid code, token or wait finish. 30,000 rows a day are reserved for the sync relay.
- **Janitor crons:** 13 D1 queries daily, 4 hourly (a 50-query cron budget shared with the relay: `docs/relay.md`). D1 Time Travel keeps 7 days; pairing codes expire in 10 min and are deleted within 70 min.

## Snapshot, Prompt Injection, MCP Tools and Public Data
- **Snapshot v1 (`core/agent`):** carries no mail, login, feed links, notes, file contents, card text or matriculation number; strips course passwords; marks chat-only info `unofficial`. Punkte go only to `points` fields, which an older server doesn't read, and an older app leaves them out, so either side withholds Punkte as before. A degree with a part in Punkten has no Gesamtnote: each part's Fachnote stays on its own scale without a weight (which would invite an average), with a note that the Prüfungsordnungen don't set how a Fachnote in Punkten counts and the Prüfungsamt decides, so an assistant neither invents a Gesamtnote nor converts.
- **Prompt injection residuals:** defanged text ("evil [dot] dev"), rare HTML entities left unexpanded, plain-text prompt instructions (mitigated by system instructions).
- **Public data:** one Mensa fetch at a time per isolate under `waitUntil`, never queued across requests: in workerd, waiting on another request's promise ends in an HTTP 500 hung cancellation. Mensa reuse: Philip, 23.11., accepted the Impressum risk; switch it off in one line if asked.
- **Eval:** changes to assistant-visible instructions, tool descriptions, errors or output shapes run `pnpm --filter @studium-autopilot/connector-worker run eval` (cases in `apps/connector/evals/`).

## Running locally and Deploying
`src/dev.ts` (`wrangler dev --env dev`) adds demo data and `Bearer dev`.
```
pnpm --filter @studium-autopilot/connector-worker run migrate:local
pnpm --filter @studium-autopilot/connector-worker run dev               # http://127.0.0.1:8787
E2E_STEP=pair E2E_STATE=<file> pnpm --filter @studium-autopilot/connector-worker run e2e   # then deck, plan, revoke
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
- **Post-deploy checks (read-only):** Workers Logs hold no request URLs, headers or bodies (invocation logs stay off); `/.well-known/*` if app IDs changed; a single custom domain with TLS certificate; the `ready` alert mail arrives within 1 hour; run `E2E_STEP=pair,deck,plan,revoke` by hand if inbox code changed.

### Alerts (`ALERT_MAIL` → `ALERT_TO`)
Mails carry only kinds, counts, timestamps and known enum names, never tokens, codes, IPs or student text; `ALERT_TO` is never logged. A missing Monday `weekly` mail signals a broken channel. Relay findings join the cron check with a 30 s cap, so a hung relay never blocks connector alerts.
- **Channel setup (Philip, Cloudflare dashboard):** (1) onboard Email Routing on `studium-autopilot.de`; (2) add TXT `_dmarc` `v=DMARC1; p=none`; (3) add and verify the destination address; (4) `npx wrangler secret put ALERT_TO --env=""`; (5) deploy; (6) confirm the `ready` mail has `spf=pass`, `dkim=pass header.d=studium-autopilot.de`, `dmarc=pass`; (7) tighten `_dmarc` to `v=DMARC1; p=reject`.

## CPU and Residual risks
- **CPU (Workers Free 10 ms/req):** one sealed snapshot blob, not per-tool slices, since `overview` needs ~92 % of its bytes. A 5 MB file (6.7 MB sealed base64) costs ~10 ms p50 / ~20 ms p99 on the PC (~18 ms on ARM, ~4 ms of it the JSON-safety check); if Workers ends requests for CPU, lower `MAX_SEALED_FILE_BYTES`. Watch p99 in the Cloudflare dashboard; other levers are time-slicing snapshots, smaller text-pack shards and faster `readSentDeck` scanning.
- **Residual risks:** (1) the Cloudflare account owner has code, pepper, in-request K and 7-day D1 Time Travel (mitigation: 2FA); (2) code phishing or a careless approval tap through a known client (mitigation: client name warning, mandatory "Neue Verbindung" confirmation with tombstones, Trennen); (3) the 3,000 link slots can be filled by someone with the invite or genuine iPhones within the 20/h and 300/day caps; (4) isolate-memory rate limits don't stop distributed traffic (D1 global write caps bound the damage); (5) a steered or phished confirmed grant can queue 1 deck 20× a day, flip Lernplan ticks or share 50× a day, or request 17 downloaded ILIAS files a day (59 credentials at their limits fill the 1,000 global requests for an hour; 177 spend the 3,000 daily uploads: files stop, nothing else); (6) APNs/FCM see push timing, request id and assistant label (never titles or documents), and many cold isolates at once can hit APNs `TooManyProviderTokenUpdates` (failing cleanly to `device_unreachable`); (7) ChatGPT tested against fixture metadata, not live.
