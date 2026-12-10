# Connector (`packages/core/src/agent`, `packages/connector`, `apps/connector`)

A remote MCP server that lets a student's AI assistant (Claude, ChatGPT and other MCP clients) read what the app knows: the
next days, timetable changes, deadlines, exams, grades, the study plan, new ILIAS documents, to-dos and the Mensa. It writes
only proposals: a flashcard deck (`send_flashcards`, Inbox) and ticks and the share of the Lernplan (`update_study_plan`, Inbox ›
Plan), each sealed and waiting until the app takes it from a connection the student confirmed; nothing else of the student's
changes. With the text pack (Document text) it also searches and reads the text of the student's downloaded ILIAS documents.
The app uploads one sealed snapshot per student; the server answers from it and never contacts ILIAS or Alma. A second,
public endpoint answers from the central data and the canteens without any login. It runs on Cloudflare Workers with D1 and R2,
at `https://mcp.studium-autopilot.de` and nowhere else (HTTPS only). The app's side of the promises is AGENTS.md rule 10 › AI
connector; this doc says how the server keeps them and why.

## Trust boundaries
| Boundary | Who is on the other side | What crosses it | What the server trusts |
|---|---|---|---|
| App → `/v1/*` | the student's app, authenticated by its upload credential | K (with each code request), the sealed snapshot, the sealed text pack (streamed to R2, never read by the route), heartbeats, Trennen; back: the sealed decks and plan changes an assistant sent | nothing in the snapshot: it can't read it; it checks size, version byte and rate |
| Device → `/v1/sync/*` (the sync relay, docs/relay.md; R2 `SYNC` and D1 `RELAY`, `--jurisdiction eu`) | the student's devices of any kind, each by its device token | sync files, their names, device labels and a join's blob, all sealed under keys from S, which the server never gets | nothing: **end to end**, it can open none of it; it checks lengths, caps and the token's hash |
| AI client → OAuth (`/authorize`, `/token`, `/register`, `/revoke`) | claude.ai, ChatGPT, Claude Code, … and anyone pretending to be one | client ids, redirect URIs, PKCE, codes, tokens | nothing: client and redirect are checked against the client's own metadata or registration |
| Student's browser → `/authorize` | the student typing the pairing code or approving in the app (or a phished student) | the pairing code, the sealed sign-in and its cookie; the wait page's reloads | the code, or the app's answer under its credential, proves the link; the page and the app name the client so the student can refuse (Approving in the app) |
| Server → client metadata URL (CIMD fetch) | the known clients' hosts only, below the path each vendor documents | a GET, at most 5 KB back | only the document's `client_id` and `redirect_uris`, after URL and size checks (OAuth › SSRF) |
| AI client → `/mcp` | a client holding a live access token | JSON-RPC; tool results back | the token selects one grant of one link; tool arguments are validated |
| AI client → the inboxes → app | the assistant of a grant, steered by the student or by text it read, or a phished grant | card text (≤ 16,000 bytes, 400 lines) or chapter ids, checked and parsed by the server; sealed under K to the app | nothing: only what passes the readers is queued; the app applies it only from a connection the student confirmed (Inbox) |
| Anyone → `/open/mcp` | any MCP client, no login | JSON-RPC; public data back | nothing; no student data is reachable from here |
| Snapshot and public text → agent | ILIAS pages, fellow students' uploads, the central data, to-dos, the Studierendenwerk's meal plans, the documents' text | titles, excerpts, infos, meal names, page text | treated as data: every string is cleaned (Prompt injection) |
| Server → GitHub Pages | the central data (`studium-autopilot.github.io/ecoba-daten/v1/`) | GETs below that URL only | manifest checksums, then the app's own readers |
| Server → Studierendenwerk feed | `www.my-stuwe.de`, exactly the canteens' feed URLs (Public data) | a GET with the canteen and the minute, nothing of a student; ≤ 256 KB back within 5 s | nothing but the reader's frame |
| Worker → Email Routing → Philip's mailbox | Cloudflare's mail servers, his mail provider | the alert mail: kinds, numbers, times, what to do (Deploying › Alerts) | n/a; nothing comes back |
| Worker → Cloudflare's GraphQL Analytics API (`api.cloudflare.com/client/v4/graphql`, hourly, only with `CF_ANALYTICS_TOKEN`) | Cloudflare, same account | the read-only token, the account's id and a time range; back the account's usage | only numbers in the shape `analytics.ts` reads; anything else is `analytics_failed` (docs/relay.md › Budgets and the brake) |
| Worker ↔ R2 (`TEXT`, `--jurisdiction eu`) | Cloudflare's object storage, same account | the text pack as the app sealed it; ranges of it back | nothing: every piece is opened under K and checked by its reader |
| Worker code, D1 and R2 ↔ Cloudflare account | whoever controls Philip's Cloudflare account | everything | **not end to end:** the Worker holds K and the plaintext during each request; the relay's files are (`/v1/sync/*` above): the account can withhold or delete them, never read them |

## Secrets and where they live
| Secret | Made by | Lives | Stored by the server as |
|---|---|---|---|
| K, the link's key (32 bytes) | the app (`expo-crypto`) | Keychain, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` | only wrapped: under the pairing code and pepper (10 min), the authorization code (60 s), each live access and refresh token |
| Upload secret U (32 bytes) | the app | Keychain | SHA-256 of `<link id>.<U>` (`links.credential_hash`) |
| The sync relay's space key S and device token T (32 bytes each, docs/relay.md) | S the device that sets the space up, T each device | Keychain `relay.space`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; in the Windows app the main process's vault (`safeStorage`), never in the page | S never: only wrapped under a join code that never reaches the server, claimable 10 minutes, then cleared within about an hour (sooner when claimed, replaced or the space goes); T as SHA-256 of `<space>.<slot>.<T>` |
| App Attest key (P-256) | the iPhone's Secure Enclave, one per link | the device; never leaves it | nothing: Apple's attestation of it is checked once, at `POST /v1/link` (App Attest) |
| Pairing code (10 Crockford characters, 50 bits) | the server | shown in the app, typed by the student | HMAC-SHA256(pepper, code) as the row key; K wrapped under HKDF(pepper ‖ code) |
| Pepper (32 bytes) | `deploy-phase3.sh` | Worker secret `PEPPER` only (dev: a fixed, public value in `[env.dev.vars]`) | not stored; without it the Worker answers 503 |
| Invite (32 bytes, base64url) | `deploy-phase3.sh` | Worker secret `INVITE` and `~/.studium-autopilot/connector-invite` on Philip's PC (dev: a public value in `[env.dev.vars]`); never in the app (Limits › The invite) | not stored; without it no link can be made by invite (403, alert `invite_unset`) |
| `APP_ATTEST_APP_ID` (not a secret: the team id is in every IPA) | Philip | Worker secret, so `wrangler deploy` keeps it (App Attest › The switch) | n/a |
| `ANDROID_KEY_APP` (not a secret: package and signing digest are in every APK) | Philip | Worker secret, as `APP_ATTEST_APP_ID` (Android key › The switch) | n/a |
| An Android key attestation key (EC P-256) | the phone's TEE or StrongBox, one per link or space | the device; never leaves it | nothing: Google's chain of it is checked once, at `POST /v1/link` or `/v1/sync/space` (Android key) |
| Analytics token (read-only: Account Analytics: Read) and the account's id | Philip (docs/relay.md › Going live) | Worker secrets `CF_ANALYTICS_TOKEN` and `CF_ACCOUNT_ID` | not stored; sent only to Cloudflare's GraphQL API, never logged; without them nothing is asked |
| Philip's mail address (private; the repo will be public) | Philip | Worker secret `ALERT_TO`, set by him; a destination address verified in the account's Email Routing (dev: an invented one) | not stored; never logged or in a mail's text; without it no alert mail goes out (`alert_mail: unset`) |
| Pending sign-in (client, redirect, state, PKCE challenge, nonce, expiry) | the server | the consent page's form, sealed with AES-256-GCM under HKDF(pepper, "session:<issuer>"); its 16-byte nonce also in the `__Host-sa-session` cookie (Secure, HttpOnly, SameSite=Strict, 10 min) | nothing: no row until the code is right |
| Approval request token (a random 16-byte id, the client, the expiry) | the server, at `GET /authorize` for a known client | sealed into the sign-in, the wait page's links and QR code, the app while it asks; AES-256-GCM under HKDF(pepper, "approval:<issuer>") | the app's answer under HMAC(pepper, "approval:<id>"); a Ja's K wrapped under HKDF(pepper ‖ "approval:<id>") until the browser takes it, ≤ 10 min (Approving in the app) |
| Authorization code (32 bytes) | the server | the client, ≤ 60 s | SHA-256; K wrapped under it |
| Access token `<grant id>.<32 bytes>` | the server | the AI client, 1 h | SHA-256; K wrapped under it |
| Refresh token `<grant id>.<32 bytes>` | the server | the AI client, 30 days idle | SHA-256; K wrapped under it; the last 100 hashes for reuse detection |
| Snapshot, text pack, deck and plan change plaintext | the app; an AI client for decks and changes | the phone; the Worker's memory during one request, only what that request opens | never: every blob is `AES-256-GCM(K, gzip(JSON))` (Crypto) |
| Cloudflare account, deploy rights | Philip | his login with 2FA | n/a; whoever has it can change the code (Residual risks) |

## Endpoints and their authentication
The routes and their answers are in `packages/connector/src/connector.ts` and `app/*`; the rules they keep:
- `/mcp` takes only a live access token bound to this MCP URL; without one 401 with `WWW-Authenticate: Bearer
  resource_metadata=…`, `initialize` too. Which tools a token gets depends on its link (Tools).
- Every `/v1/*` call but `POST /v1/link/challenge` and `POST /v1/link` needs `Bearer <link id>.<U>` and reaches only that link's
  rows (a deck or change of another link is 404). A wrong upload secret is 401, a deleted link 404, so the app knows to
  link again. `POST /v1/link` needs an attestation or the invite, checked before D1 is asked anything (App Attest, Limits › The
  invite).
- `/v1/sync/*` is the sync relay's while its switch `SYNC_RELAY` is `on` (docs/relay.md), with credentials of its own; off, it
  is 404 as any unknown path.
- Every request with a browser `Origin` to `/mcp`, `/open/mcp` or `/v1/*` is 403, before credentials. Everything else is 404.
- `GET /authorize` writes nothing to D1; an error goes back to a known client only, never to a registered client's redirect
  (OAuth › Authorize). `GET /authorize/wait` needs the sign-in's cookie and writes only when it finishes; `GET /approve/<token>`
  is a page that writes nothing; `POST /v1/link/approval` and `/answer` are link routes (Approving in the app).
- `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` come from the environment alone, before anything
  else is asked (Approving in the app › Universal links and App Links).
- `POST /revoke` always answers 200.
- Every answer that carries a token or a challenge is `no-store`.
- All of it only over HTTPS to the default port (below).

## HTTPS only (`apps/connector/src/https.ts`)
The connector has one address, `https://mcp.studium-autopilot.de`. Cloudflare also hands a Custom Domain's Worker plain HTTP
(port 80, and 8080, 8880, 2052, 2082, 2086, 2095), HTTPS on its other ports (8443, 2053, 2083, 2087, 2096) and the host with a
trailing dot (`mcp.studium-autopilot.de.`, which the URL parser keeps as another host), and the issuer and every URL are built
from the address a request came to: each would be a connector of its own, the plain ones serving `/authorize` and `/mcp`
unencrypted. The OAuth login can't read or write zone settings (Always Use HTTPS), so the Worker decides, first, before it
reads a body or asks D1 (`https.test.ts`, `httpsRules.test.ts`):
- **Served:** HTTPS to the default port of the canonical host (lowercase, no trailing dot). HTTPS means the URL's scheme, and
  `X-Forwarded-Proto` and `CF-Visitor` where present must say `https` too: a header can only make a request count as plain,
  never a plain one as HTTPS, so with an odd one a client refuses only its own request.
- **HSTS** on every answer over HTTPS: `max-age=31536000; includeSubDomains`, no `preload`. `includeSubDomains` reaches only the
  names below `mcp.studium-autopilot.de`, where nothing is served, never the zone's apex or `www`. Never over plain HTTP:
  browsers ignore it there.
- **GET and HEAD anywhere else** without an `Authorization` header: 301 to the same path and query on
  `https://mcp.studium-autopilot.de`, never the dotted host, no body. `/authorize` too: its query holds nothing secret (codes go
  back only through the client's redirect, the pairing code only in the HTTPS page's POST), so the Location repeats nothing an
  eavesdropper hasn't read, and the redirect lands the student on the HTTPS page, whose `__Host-` cookie works.
- **Everything else:** 403 `{"error":"https_required","origin":"https://mcp.studium-autopilot.de"}`, a GET with a credential
  too. A body or credential sent in the clear is already out; a redirect would let the client go on sending it, a refusal
  makes it fail until its URL is fixed. The canonical URL that a header calls plain is refused, not redirected to itself.
- **Plain HTTP to `127.0.0.1`, `localhost` or `[::1]`** is `wrangler dev` (the dry run, the e2e, tests): served as it comes,
  without HSTS. Cloudflare routes no other host than the custom domain, in its two spellings, to this Worker.

Every deploy proves it on the live address: step 5 waits until the address answers as a version that serves HTTPS only
(`scripts/address-wait.mjs`: its issuer, and HSTS) three times in a row, 5 seconds apart, then sends `scripts/https-check.mjs`'s
requests (invented values, an unknown client, nothing D1 reads or writes) to the canonical address, `http://` on 80 and 8080,
`https://…:8443` and the dotted host, and stops unless each answer is as above (`https.json`). The wait can't tell the new
version from the one before (both send HSTS); this deploy's own gate code is proven by CI and by the requests after the wait.
The dry run sends them to local copies of the production Worker that `wrangler dev` hands those hosts (`--local-upstream`,
`--local-protocol https`); not port 80, since wrangler dev rewrites every answer header naming the host back to its own
address, so the redirect would read as one to `127.0.0.1`. A stop there comes after the deploy, and the checks may meet an
edge still on the previous version: run it again once; a second stop is real. If the address itself is refused (403
`https_required`: a scheme header Cloudflare sends otherwise than documented), the wait stops at once: no client gets in until
the previous version is back, and a rerun would only deploy the same code again.

### The way back
Roll back to the version that was active before the deploy (Philip's call). Step 3 reads it before it deploys (`wrangler
deployments status --json`, read-only; only the version id is printed), and every stop after that prints the command as it
runs from the repo root in Git Bash, `cd apps/connector && npx wrangler rollback <id>` (the repo's wrangler; from the root
wrangler finds no `wrangler.toml`). So does an interrupted stop (Ctrl-C, TERM or HUP: exit 130) and a command that failed
without a stop of its own, on the run's own stderr (`phase3-common.sh`, `exitTrap.test.ts`). A stop whose terminal is gone
prints nothing; `connector-rollback-to` (below) still holds the id. A bare `wrangler rollback` takes
the newest earlier deployment, which after a `secret put` in step 4 is the same code: always name the id.

**wrangler confirms a rollback by itself without a terminal** (`handleRollback` in its `cli.js`): it asks for a message and
"Are you sure…", and without a terminal takes the defaults, yes. An agent that runs the printed command rolls back without
being asked, so Philip decides first. After a `secret put` in step 4 Cloudflare refuses the rollback (code 10220) and wrangler
asks whether to go on, naming the changed secrets, and forces it on yes, again by itself without a terminal; no flag refuses
it. So a stop after a run's `secret put`, and every stop of a rerun after it, names the secrets put (`way-back.sh`,
`wayBack.test.ts`). The version that comes back may run with its own secret values (unverified: Cloudflare's docs don't say).
After a rollback past `--rotate-invite`, `~/.studium-autopilot/connector-invite` may no longer match the INVITE the Worker
checks, and the value before the rotation is kept nowhere: if a link made with the copy is refused, a deploy with
`--rotate-invite` makes the two match again. A pepper that goes back only ends sign-ins in flight. D1 stays as it is.

A rerun after a run that had deployed finds that run's code active, so the first run keeps the id, with its time and commit, in
`%LOCALAPPDATA%/studium-autopilot/connector-rollback-to` before it deploys (`scripts/way-back.sh`, `wayBack.test.ts`), and a
rerun names that id in every stop. A run that reaches done removes the file, and so do the stops of step 7 after which the
deployed version stays (Deploying › If step 7 stops), and `rollback-phase3.sh --yes`. **If Philip keeps the deployed version
after any other stop, delete the file** (every stop says so): otherwise the next deploy names the version before the kept one
as its way back, which skips the code that served since and is older than the migrations D1 got since. If the file was deleted
while an earlier run's deploy is active, a rerun names the active version: take the id the earlier run printed in step 3, or
the deployment before it in `wrangler deployments list` (read-only). Written by hand, the file is one line, `<version id> <time>
<commit>`, then ` PEPPER,INVITE` for secrets a run of the series put (names, never values); write it with `Set-Content
-Encoding ascii`, not PowerShell 5.1's `>` (UTF-16, which stops a run). **Never `deploy-phase3.sh rollback` for this:**
it deletes the Worker and the database. A Worker without a deployment has no version to go back to, and the stop says so; an
active deployment split between versions stops step 3 before it deploys.

## Crypto (`keys.ts`, `snapshotBlob.ts`, `inbox/deckBlob.ts`, `plan/changeBlob.ts`, `pairingCode.ts`)
- **Every blob** (snapshot, deck, deck title, plan change, text pack piece) is a version byte (where it has one), a 12-byte IV
  and AES-256-GCM with its tag over gzip(JSON), with associated data that names its kind, its link and its own id
  (`studium-autopilot deck v1\n<link id>\n<deck id>`, …; the snapshot: the link id and the contract version). So no blob can be
  moved to another link, id or place, and none opens as another kind (`deckBlob.test.ts`, `changeBlob.test.ts`,
  `textPack.test.ts`).
- **Decks, changes and the text pack are sealed under K itself**, not a key derived from it: the app opens them, and expo-crypto
  offers digest and AES but no HKDF.
- **Inflating is capped**, since the device that seals may be an attacker's own: the server inflates a snapshot to at most 2 MB
  (13 times the 150 KB worst case), fed in 1 KB slices and stopped as soon as the output passes the cap, so a 50 KB upload that
  inflates to 50 MB costs about 3 MB and answers `not_available` (`decompressionBomb.test.ts`). The app inflates a deck to at most
  256 KB and a change to 64 KB, and reads each with the server's own reader (`readDeckPayload`, `readPlanChange`): anything else
  is `invalid`.
- **Beside a sent deck** (`inbox/deckCheck.ts`): its digest `HMAC-SHA256(K, "studium-autopilot deck digest v1\n" ‖ JSON)` and its
  title sealed apart, so a send compares and names the waiting deck without opening it. Without K a dump tells from the digest
  only whether two are equal, and a link holds one deck. A plan change keeps nothing beside it: a resend is told apart by
  opening this grant's newest change, at most 1.5 KB.
- **Wrapped K:** `AES-256-GCM(HKDF-SHA256(secret, salt "studium-autopilot connector v1", info "<purpose>:<owner>"), K)` with the
  same info as associated data. Purposes `pairing` and `authorization` (owner: link), `access` and `refresh` (grant): a secret of
  one purpose or owner can't open another's. The same sealing under the pepper, purpose `session`, carries a pending sign-in.
- **Per request on `/mcp`:** the token's grant id → one D1 read → its SHA-256 must be a live access slot of that grant for this
  MCP URL → K unwrapped under the token → the snapshot opened only when a tool needs it. A forged token fails twice: no hash
  matches, and K doesn't unwrap.
- AES keys are checked to be 32 bytes; base64url is decoded strictly (one spelling per value).

## Store (`store.ts`, `apps/connector/src/d1Store.ts`, `d1Inbox.ts`, `d1PlanInbox.ts`, `migrations/`)
D1 (created with `--jurisdiction eu`) holds the tables of `migrations/`; the text packs live in R2 (Document text). Blobs are
stored as base64 text: D1 returns BLOBs as arrays of numbers, which costs CPU. **What must hold when two requests meet is one
statement each:** codes are taken with `DELETE … RETURNING` (one caller wins), a grant is inserted only while its link exists and
has fewer than 3, a refresh writes only if the grant's version is unchanged (else it reads again), an upload or heartbeat only
while its limits allow, a registration only while the day's count and the registered clients (`totals`) are below their caps,
a deck only while its grant lives, the link's day allows it and the link's place is free, ran out or holds the sender's deck
it compared, a Lernplan change only while its grant lives, the link's day allows it and the link's changes stay within their
caps (Inbox › Plan). A count's day only moves forward: a write stamped with an earlier day than the row's is refused and
decided again on the new day (`planInboxDays.test.ts`, `inbox.test.ts`, `registrationCap.test.ts`).

**A dump of D1 holds no key, secret or plaintext**, a deck's and a change's included (`store.test.ts`, `databaseDump.test.ts`,
`inbox.test.ts`, `planInbox.test.ts`; the dump tests decode every base64 value and inflate gzip wherever it starts in one, so
a blob written unsealed is found: `dumpOf` in `testing.ts`).

## Inbox (`inbox/`, `app/deckApi.ts`, `apps/connector/src/d1Inbox.ts`)
`send_flashcards` lets an agent send the student one flashcard deck. From consent 4 (Philip, 25.11.: a deck shouldn't wait for
Übernehmen) the app adds it on its own, only from a confirmed connection, as a new deck with fresh note ids, and names it atop
Karteikarten with Rückgängig; below consent 4 it shows it, and the student takes or discards it. The tool's texts cover both.
- **Only for a link whose app shows decks.** One production Worker serves every app version, and 1.0.0 has no deck screen and a
  consent that doesn't mention sending. So the app announces it with the header `studium-autopilot-decks: 1` (`DECKS_HEADER`) on
  every call to `/v1/*` once its student saw the consent part "Was dein Assistent dir schicken kann"; the server keeps it as
  `links.decks` and follows each call (one row written when it changes, nothing per request), so it follows the app installed
  now: a build without decks installed over one with them takes the tool away again, rather than an assistant being told a
  deck was queued that the app can't show. A deck waiting when the flag goes off stays unlisted until an app that shows decks
  calls, within its 14 days (`appClient.test.ts`). Only then does a token get an inbox (`access.ts`), and only an access with an
  inbox is offered `send_flashcards` (`tools/registry.ts`). Any other link's tokens and the dev token get the reading tools and
  instructions byte for byte as without the tool (`tools/golden/tools-list-without-decks.json`, `tools/endpoint.test.ts`); a call
  of `send_flashcards` there is answered as any name the server doesn't have. Since the list differs per link, `tools/list` and
  `server/discover` on `/mcp` say `cacheScope: "private"`. The consent page can't say it either way: it shows before the code names
  a link (Pairing and code phishing).
- **Parsed on the server, once.** The text goes through core's `readSentDeck` (the app's own card format) after the argument
  reader checked its caps (16,000 UTF-8 bytes, 400 lines; ≤ 1,000 cards, a title ≤ 60 characters after cleaning, a module that is
  a code). The tool says "One card per line", and the reader holds to it for one-line cards (`docs/learning.md` › One card per
  line). **Only a text that loses no line is queued:** lines that would yield no card come back as `invalid_argument` with
  `lines`, and nothing is stored. What is stored is the parsed result, sealed, so the app imports exactly what the agent was told
  and never parses the agent's text again. Before sealing, the payload passes the app's own reader, since the parser's cleaning
  (NFC) can grow a field past what the reader takes: such a deck is `invalid_argument`, rather than a deck the app refuses
  (`sendTool.test.ts`).
- **One deck per link.** A new one waits only where none waits or the one waiting ran out; the same grant may replace its own
  with `replace=true`, and the same notes again answer `unchanged` and write nothing (decided by the digest alone). Another grant
  gets `deck_waiting` that names nothing of the deck. **No send opens the waiting deck** (`deckStore.test.ts` counts it), so
  these answers cost no more than queuing one. A write the statement refuses is decided again on a fresh read once, then
  `rate_limited` with `retry_after: 1`, never "ended" (`inboxRaces.test.ts`). 20 sends a Berlin day per link, ≤ 8,192 bytes
  sealed. Every rule is checked again by the statement that writes, so requests at once can't pass it (`inbox.test.ts`,
  `inboxRaces.test.ts`).
- **Shown only from a confirmed connection.** Listings carry a deck and `GET /v1/deck/:id` its blob only for a deck whose grant
  the student acknowledged and that hasn't run out. A phished grant's deck waits unseen; Trennen deletes it with the grant.
- **14 days.** A deck the app didn't take is no longer served after 14 days, and the daily janitor deletes it.
- **What the tool can't do:** open the snapshot (it gets the inbox, never the snapshot: `mcp/methods.ts`), touch a deck the
  student has, or carry anything out: its answer holds the agent's own text, cleaned, and counts.
- **The dev token** (`Bearer dev` in dev mode) has no inbox, so it is offered the reading tools only.

### Plan (`plan/`, `app/planApi.ts`, `apps/connector/src/d1PlanInbox.ts`)
`update_study_plan` lets an agent tick or untick chapters of the student's Lernplan as understood and set the share. The app
applies a change on its own, only from a confirmed connection, shows it under Lernen with "Rückgängig", and a chapter the student
changed after it was sent keeps the student's choice (The app side).
- **Only for a link whose app applies changes**, announced with `studium-autopilot-plan: 1` (`PLAN_HEADER`) once its student saw
  the consent that says so, kept as `links.plan` and followed like `links.decks`, and only together with decks (the consent that
  allows plan changes includes decks, so a plan link without decks isn't made: `planApi.test.ts`). The other tiers' tool lists
  stay byte for byte (`golden/tools-list-without-decks.json`, `golden/tools-list-with-decks.json`, `endpoint.test.ts`).
- **The write opens the snapshot**, so a mistyped id fails during the agent's call instead of being dropped by the app days later.
  `module` resolves to exactly one module that has chapter rows in the plan; each id must resolve to exactly one of its rows
  (core's `resolveChapterId`), else nothing is stored and the answer names the first five problems with suggestions
  (`updateTool.test.ts`, `chapterLookup.test.ts`, which also holds an error's cost to that of five ids). A module the upload's row
  budget left out is `not_available` with a `next` saying the student ticks those chapters in the app.
- **The payload** (`plan/planChange.ts`): ids in the order sent, each once, never in both lists, at most `MAX_CHAPTER_IDS`;
  `share` 60, 70 or 80 only, the choices of the app's "Alles verstanden nach" sheet. **"From the target grade" stays the
  student's own choice, never an assistant's.** Every change passes `readPlanChange` before it is sealed, and the app reads with it.
- **A queue of immutable changes, not one merged row.** The app applies each once and deletes it, so a change the student undid
  is never served again, as it would be from a row merged anew. Up to five changes and 1,536 sealed bytes wait per link
  (`changes_waiting`), 50 writes a Berlin day (`rate_limited`), 7 days (`PLAN_CHANGE_DAYS`). The same change again from the grant
  whose newest it is answers `unchanged`. Two identical calls at once may both queue: harmless (the second applies as a no-op,
  both count), so no lock guards it. **Bytes are the sealed blob's length everywhere** (D1 keeps `sealed_bytes` beside the
  encoded text), never the text's `LENGTH`; with another measure a write near the cap would answer `busy`, not `changes_waiting`.
- **On D1** a write is one batch: it first deletes the link's changes that ran out, so a link holds at most the caps' worth on
  disk whatever the janitor does (`planInboxDays.test.ts`), then inserts with every cap as its condition
  (`planInboxRaces.test.ts`). `plan_inbox` is an ordinary rowid table, not `WITHOUT ROWID`: there a row over about 1 KB spills
  into an overflow page of its own, and two changes of 1,024 sealed bytes took 9.6 KB a link against 4.3 KB, past the 400 MB stop
  for 3,000 links. `listed` returns at most five, since the app reads a longer list as unreadable.
- **Shown only from a confirmed connection**, oldest first, at most five; other links' answers carry no `plan`, and their
  `/v1/plan/:id` is 404.
- **What the tool can't do:** change anything but ticks and the share. Its answer holds the ids as resolved and counts; the log
  has its name, status and duration only.

## Document text (`text/`, `app/textApi.ts`, `apps/connector/src/d1Text.ts`, `r2Text.ts`)
The text of the student's downloaded ILIAS documents, for a student without a server of their own (Eigener Server,
`docs/mirror.md`, is the other way): the app builds a sealed text pack from its search index and uploads it; an assistant searches
it (`search_documents`) and reads pages of it (`read_document`). The phone stays the only ILIAS client; the server can't read
the pack without K.
- **App side:** the pack holds only downloaded ILIAS PDFs' page text, titles and folders, never the student's own files, mail or
  notes (AGENTS.md rule 10). The main consent names it from consent version 5, and a link agreed under 4 or lower sends no text
  before the one-time "Neu:" notice was shown. It goes at most hourly and four times a day, only when its content changed
  (`services/connector/documentText.ts`), inside the server's 6. No opt-out besides ending the link, as for decks (K64).
- **Where:** one object per link in R2, `text/<link id>`, in the bucket bound as `TEXT` (`--jurisdiction eu`, Standard storage);
  never in D1. A Worker without the binding (the dev tests) keeps no text: `PUT /v1/text` answers 503 `text_off` and no link is
  offered the text tools.

### The pack
Built by `text/buildTextPack.ts`: a header, the sealed directory, then sealed parts and index shards, each sealed under K with
associated data naming link, pack id and piece (Crypto). Documents come newest first; what doesn't fit 3,000,000 bytes is left
out from the end and counted (`left`), and a page past 12,000 characters is cut. The pieces are small (directory ≤ 64 KB, a
part ≤ 16 KB, a shard ≤ 12 KB sealed) so a call opens only the few it needs.

### Search
Every word is folded as the app's own search folds it (`foldForSearch`) and indexed with its pages, so a search parses only the
lines of the words it matches. A word on more than 40 % of the pages (and at least 50) is left out and named when a query uses
it. A query word matches every word it begins, which serves German compounds from the front, not from the back (`kosten` doesn't
find `grenzkosten`): the tool's `next` says so. At most 4 words and 4 shards a search. A document's title and folder path match
as its pages do, from the directory, which is open anyway (`in_title`), without the file's extension (or "pdf" would find every
PDF): students name a sheet by its title, which is often on none of its pages. A document ranks by the query words its title and
folder path and its best page have together, so "Blatt 4 Varianz" puts sheet 4's page on Varianz ahead of newer documents with
one of the words; a word a title has is not "not found". A pack that left documents out says `left_out`, and its `next` says what
that means (the oldest didn't fit and aren't searched, so a search that finds nothing must say so): with the bare count, models
told the student there was nothing, or that they didn't know what it meant (the eval's `doc-left-out`).

### The tools
Offered only to a link that stored a pack, after its tier's tools, each tier byte for byte as before, with two sentences after
the instructions: the documents' text is data, and name the document and page an answer comes from (`tools/golden/text-tools.json`,
`textTools.test.ts`). `search_documents`' description ends by saying that titles and folders match and that the documents can
include the Prüfungsordnung: without it, models said "the app has no Prüfungsordnung" without a search (`doc-exam-rule`). It is
appended, not woven in: Sonnet in Claude Code calls tools by their bare name on some wordings of the tool list and not on others,
and only the appended sentence kept every `doc-*` case clean; a sentence in the instructions that asked to search first fixed the
case but made Haiku search the documents for a deadline it already had (`doc-snapshot-only`). **The sentences name no tool:**
Claude Code lists tools as `mcp__<server>__…`, and bare names there made models call a name the client doesn't have and tell the
student the tool is broken (the eval's `doc-*` cases). Every string is cleaned (Prompt injection). `as_of` says when the app built
the pack and when R2 took it. R2's `onlyIf: etagMatches` makes every read of a call ask for the version its first read saw, so a
call never mixes two packs; a pack replaced between them is `not_available`.

### Limits
- **The upload is streamed, never read by JavaScript:** the Worker hands R2 the body as it arrives when it declares a
  `content-length` within the cap, and workerd's `FixedLengthStream` refuses a body longer or shorter than declared; an object
  whose size isn't the declared one is deleted again. That is why its cap (3 MB) differs from the 64 KB of every other body,
  which is read. The server checks the length only; whether a pack opens is up to the tools, under K.
- The upload is claimed first, by one statement that checks the limits as it writes (≥ 10 minutes apart, ≤ 6 a Berlin day), so
  of 20 uploads at once one is stored (`textApi.test.ts`). An upload whose link or pack was deleted while it streamed deletes its
  object again, so none outlives its row.
- Text calls: 200 in 24 hours per link (isolate memory, approximate like the other limits there), and the grant's 300 in 5
  minutes.
- 3,000 links at the cap fit R2's free 10 GB (below).

### R2's free tier
**R2 stays inside its free tier by construction** (10 GB-month stored, 1 million Class A and 10 million Class B operations a
month, Standard storage only). Past it R2 bills and has no spending cap, unlike D1, which just stops; so every count is bounded
by a limit the server checks durably: storage at most 3,000 links × 3 MB = 9 GB, one object per link, replaced in place; writes
at most 3,000 × 6 × 31 = 558,000 in any 31 days (the claim in D1); deletes are free; reads at most `R2_READS_PER_DAY`, 300,000 a
UTC day for everyone together, 9.3 million in any 31 days wherever the billing month begins (`text/readBudget.ts`). A call reads
at most 5 times, so before it reads it takes 5 from the day's count in D1 (`r2_reads`), by one statement that writes only within
the cap; an isolate takes 25 at a time, so the count costs a D1 row per five calls and only ever says more than R2 read. Past the
cap a text call answers `rate_limited` ("for all students together") until 00:00 UTC and reads nothing. The bucket must be
Standard (Infrequent Access has no free tier). The dashboard's R2 usage is the check (Deploying › After the deploy). The free tier
is the account's: the sync relay's bucket holds itself to 0.9 GB, 248,000 Class A and 465,000 Class B operations in any 31 days
(docs/relay.md › Budgets and the brake), so both together stay within it (9.9 GB, 806,000 and 9.77 million).

### Deletion of the pack
`DELETE /v1/text`; Alle trennen und löschen deletes the object before the rows (R2 failing: 503 and nothing deleted, the app asks
again); the daily janitor deletes the objects of the links it is about to delete before their rows and keeps a link whose object
it couldn't delete for the next run. So Trennen of every connection leaves the pack until the janitor takes the link without a
grant.

### CPU
`text/text.bench.ts` runs a pack at the cap: the text tools cost about what the reading tools cost on the demo snapshot. If the
dashboard shows them near 10 ms, the lever is smaller shards (inflating dominates).

## OAuth (`oauth/`)
- **Clients.** An HTTPS client id on a known client's host, below the path its vendor documents, is a metadata document (CIMD),
  fetched on each authorization request; its `client_id` must be the URL, its `redirect_uris` HTTPS or loopback, its auth method
  `none` or `private_key_jwt`. A `c_…` id is a registered client (DCR), for CLIs and anything else: the student sees it as an
  unknown program. Anything else is an unknown client: error page, nothing fetched.
- **Known clients** are `KNOWN_CLIENTS` in `oauth/clients.ts`, each with the vendor page that documents it. Each host counts only
  below its vendor's path, so whatever else the host serves (shared pages, uploads) can't pose as a client document; a host that
  serves no document (`claude.com`) is not one (`clientAllowlist.test.ts`). Adding a client is a deploy.
- **ChatGPT** declares `token_endpoint_auth_method: "private_key_jwt"`. A known client may declare it and is still a public one:
  PKCE and the redirect its own document lists carry the security. Our metadata offers only `none`, so ChatGPT should send
  `client_id`; if it sends a JWT client assertion, `/token` takes the client id from its subject (which must equal its issuer, RFC
  7523 §3) when the form names none, refuses one that names another client, checks no signature and reads nothing else from it
  (`oauth/clientAssertion.ts`, `chatgptClient.test.ts`). A document that declares a client secret is refused.
- **SSRF on the CIMD fetch.** Only the known clients' hosts are fetched, so a public name that resolves to a private address is
  never asked (`cimdFetch.test.ts`). The URL must be `https://<public DNS name>/<path>`: port 443 or none, no user info, query,
  fragment or dot segments, a last label starting with a letter (no IPv4 in any spelling), no IPv6 literal, no
  `localhost`/`.local`/`.internal`/`.arpa`/`.lan`/…. The fetch follows no redirect, reads at most 5 KB and gives up after 3 s
  (`outbound.ts`).
- **Redirects.** Byte for byte as registered, except loopback: any port, same host, path and query (RFC 8252 §7.3). A redirect's
  authority may hold only a DNS name or bracketed IPv6 and a port, so it can't inject into the consent page's CSP.
- **Authorize.** `response_type=code`, PKCE S256, `resource` (if sent) this MCP URL, `state` ≤ 500 characters. One scope,
  `read`, also for the writing tools (K13: a deck or change is a proposal the app shows with Rückgängig, so a scope of its own
  would add a consent screen and protect nothing more). Every redirect carries `iss` (RFC 9207). **An error goes back to the
  client only when it is a known client**, whose own metadata document vouches for the redirect; a registered client's redirect
  is whatever its registrant chose, so its errors are an error page: the connector's domain never bounces a student to an address
  someone registered (RFC 9700 §4.11.2, `openRedirect.test.ts`).
- **Token.** An authorization code is spent by its first use, lives 60 s, and needs its client id, redirect (if sent), MCP URL
  and verifier. Access tokens last 1 h, refresh tokens 30 days idle; a grant has no end of its own and lives while it is used
  (Philip, 08.12.: an agent in daily use shouldn't need a new code every quarter). Every refresh rotates
  both. The refresh token redeemed last stays valid until the new one is used and may get 2 more pairs (lost answer, parallel
  refresh); any older one the grant issued, used again, ends the grant; one never issued changes nothing. Tokens are bound to the
  MCP URL.
- **Parallel refreshes.** Each refresh writes only if the grant's version is unchanged, else reads again, at most 3 times. So up
  to three refreshes of one token at once each get a pair, and a fourth may end the grant (`refreshRaces.test.ts`). The MCP SDK
  sends one refresh per call that got a 401, so a client with four or more calls in flight when its token expires can end its own
  grant and must pair again. One that loses the race three times gets 503 `temporarily_unavailable`, which is not safe to retry
  with the same token; a client should take the newest refresh token a parallel answer gave it. Claude Code (read in 2.1.331) does: it refreshes
  under a file lock per server in its config folder and first reads the stored tokens again, taking those another session just
  stored, so its parallel sessions refresh once; each config folder holds a grant of its own.
- **Revoke.** Any live token of a grant ends the grant: its tokens and K are deleted at once. If the app acknowledged the grant,
  its row goes, and the deck and changes it sent; if not, the row stays as a tombstone (Pairing and code phishing) with them
  unseen, until the app acknowledges it.

## Pairing and code phishing (`oauth/authorize.ts`, `app/linkApi.ts`)
1. The app makes K and U, links (`POST /v1/link`) and shows the code (10 minutes, single use) and the URL.
2. The student adds the connector in the AI app; the AI app opens `/authorize`; the student types the code.
3. A further client needs a fresh code, which replaces the open one (≥ 30 s apart, ≤ 20 a Berlin day). At most 3 grants per link,
   tombstones included; a fourth is told to open the app, where ended connections go and live ones can be disconnected. Every
   listing names the link's places (`max_connections`), and the app's "full" follows it; an answer without it means 3.

**The maintainer's own links may have more places** (Philip, 08.12.: he runs several Claude Code configs on one PC, each holding
its own grant). The link's `max_grants` (NULL: `MAX_GRANTS`, 3) is set by hand, never through an API, and only on his own links:
the storage budget (Limits › D1's 500 MB) counts every link at 3 grants, and more for every student would break it. At most 10:
the app reads no listing with more connections (`connectionsOf`), the builds already installed included. From `apps/connector`,
with wrangler logged in to Philip's account (his link's id is `grants.link_id` of one of his grants, whose id is the part of its
access or refresh token before the dot):
```
wrangler d1 execute DB --remote --env="" --command "UPDATE links SET max_grants = 10 WHERE id = '<link id>'"
```
`SET max_grants = NULL` gives the link the default back; its grants beyond 3 stay until they end or are disconnected.

Defences (`pairing.test.ts`): the consent page names the requesting client in large type (a known client's host; "ein Programm
auf deinem Rechner" with its publisher for a known client's loopback redirect; "unbekanntes Programm: <redirect host>" for a
registered one, which nobody vouches for), and "Der Zugang geht an: <host>" when a known client's redirect leaves its own host.
It says to type the code only after tapping Verbinden oneself, and that Studium Autopilot never asks for it by mail, chat or
phone. The sign-in is bound to the browser that opened it (the cookie's nonce sealed into the form). **Wrong codes aren't
counted:** there is no row to count them in, and a 50-bit code, single use for 10 minutes, needs none (the Free plan's 100,000
requests a day against all 3,000 codes that could be open: one hit in 3.7 million days). **Never a lock by address:** all
claude.ai traffic shares addresses, and students share the campus NAT.

**Every new grant reaches the student.** It is marked `new` in every listing until the app acknowledges it after asking "Neue
Verbindung: chatgpt.com – warst du das?", so an answer the student never saw spends nothing. A grant that ends before that leaves
a **tombstone** (its row with client, kind and times, its tokens and K deleted), listed until the app acknowledges it. So a
phished grant that reads every tool and revokes itself at once still reaches the student (`selfRevoke.test.ts`). A tombstone
holds one of the link's places meanwhile, which bounds how many a link keeps.

The page says what the client reads, the app's consent in short (`consentText.test.ts`). That it may send a deck it doesn't say,
since the page shows before the code names a link; the app's consent or its notice said it before that link could. What a client
may change it says with that same condition, so it is true for every link, 1.0.0's included. The page has no script; CSP
`default-src 'none'`, `form-action 'self' <the client's redirect origin>`, `frame-ancestors 'none'`.

## Approving in the app (`oauth/approval.ts`, `oauth/approvalWait.ts`, `app/approvalApi.ts`, `apps/connector/src/d1Approvals.ts`)
Beside the code form the consent page offers **In der App bestätigen** (Philip, 08.12.): the student taps Ja in the app instead of
typing a code. Only for a known client (CIMD) and a known client's program on the computer (loopback): their name is vouched for
by their own metadata document. A self-registered client keeps the code alone, since anyone can register one under any name and
one tap would make phishing with it cheap.
**The switch** `APPROVE_IN_APP` (a Worker secret; `on`, anything else or unset is off): off, the page offers the code alone and
seals no request token, so nothing can be approved. An app older than runtime 7 (iOS) or a3 (Android) opened by the button shows an
unknown page, so it stays off until the App Store and Play carry that build (Philip, 09.12.). It turns without a deploy:
`npx wrangler secret put APPROVE_IN_APP --env=""` in `apps/connector` with `on`, `secret delete` to turn it off; a TestFlight test
turns it on for the test and off again.
1. `GET /authorize` seals a **request token** into the sign-in: a random request id, the client as the page names it (host,
   kind, "Der Zugang geht an") and the sign-in's expiry, AES-GCM under HKDF(pepper, "approval:<issuer>"). Nothing is written.
2. The button leads to the **wait page** (`GET /authorize/wait?session=…`), which needs the sign-in's cookie as the code form
   does. On a phone its button opens the app by the app's scheme (`studiumautopilot://approve/<token>`; on Android an `intent:`
   link that names the package, so no other app takes it); on a computer it shows a QR code of the universal link
   `https://mcp.studium-autopilot.de/approve/<token>`, drawn as inline SVG (CSP `default-src 'none'`). Why two links: iOS and
   Android keep a tap on a link to the page's own host in the browser, so the universal link works only from the camera or
   another app. The page has no script: it reloads itself (meta refresh every 3 s, every 10 s after 2 minutes) and leads back to
   the code form.
3. The app (`/ki-bestaetigen`) asks `POST /v1/link/approval` with the token: the client, kind, `to`, expiry and the link's
   places; nothing is written. It names the client exactly as the page did, says what Ja gives, and warns to tap Nein for a link
   or QR code someone sent.
4. `POST /v1/link/approval/answer`: Ja carries K as a code request does; the server wraps it at once under HKDF(pepper ‖
   "approval:<id>") and stores the answer under HMAC(pepper, "approval:<id>") for the link whose credential sent it. Nein stores no K.
5. The wait page, asked by the browser that holds the cookie, takes a yes once (the row becomes `used`, the wrapped K deleted),
   checks the link's places and finishes as a typed code does: an authorization code with K wrapped under it, the client's
   redirect with `code`, `state` and `iss`. After Nein a known client gets `access_denied` with its `state`.

**The rules:**
- **K never leaves the device in a new way**: in one TLS request's body to the connector, as a code request sends it, and stored
  only wrapped, until the browser took it or the request ran out; a copy of D1 holds no K after a yes, before or after the take.
- **The token finishes nothing.** It names a request; only the browser whose cookie nonce is sealed into the sign-in finishes it.
- **A request is answered once**, by the first link that answers, and only for that link: the body names no link.
- **A request lives with its sign-in**, 10 minutes. Its row stays until then, or until the same link answers another request (one
  row per link, so storage stays bounded), and goes with the link; the janitor deletes it after its expiry. Once the link's next
  answer replaced it, the request could be answered again within its 10 minutes, but nothing finishes twice: a browser that
  finished or got Nein lost its cookie then, and a Ja's grant needs that cookie.
- **An answer counts as one of the link's 20 pairing codes a Berlin day**, and a Ja needs a free place, as a code does. The count
  and the replacement act only for the row the call wrote (its random nonce), so a repeated answer writes nothing.
- **No Referer, no log.** Every page and redirect of it carries `referrer-policy: no-referrer` (the pages the meta tag too); the log
  names no token, sign-in or code.

| Threat | What stops it | Test (`approvalThreats.test.ts` unless named) |
|---|---|---|
| A phishing page sends the student a link or QR code to approve the attacker's sign-in | Known clients only, named in the app as on the page; the warning; the "Neue Verbindung" question and the tombstone of every new grant (Pairing and code phishing) | "a phishing page" › "that registered itself gets the code form alone"; `approval.test.ts` › "a known client whose access goes to another host" |
| A token of the attacker's own making, or altered | Sealed under the pepper: anything else is 400 | "can't hand the app a request of its own making"; "the token names nothing readable" |
| Replay of the request id | Answered once (409 `answered`), the yes taken once (a compare-and-set on its wrapped K), `used` until it runs out; the cookie goes when the browser finishes | "is answered once … counted once" |
| Approving for another link | The answer is the answering credential's link's; a `link_id` in the body is ignored | "is approved for the link that answers, never another" |
| Another browser finishing the sign-in | The wait page needs the sign-in's cookie nonce | "finishes only in the browser that opened the sign-in" |
| An answer after expiry | The token carries the sign-in's expiry: 410, and the wait page is over | "runs out with its sign-in after 10 minutes" |
| The request id through the Referer or the logs | No Referer anywhere; the token is sealed, the row's key an HMAC of the id; the log names none | "what leaks" |
| A credential writing without bound | The link's 20 codes a day, one row per link | "counts as one of the link's 20 pairing codes"; `approvalWrites.test.ts` |

**What it doesn't stop.** A student who taps Ja for a sign-in they didn't start, despite the name and the warning: the same as
typing a phished code, with less effort, and caught the same way (the "Neue Verbindung" question, Trennen). Whoever sees the QR
code (over a shoulder, a shared screen) can answer it first with their own app: Nein ends the student's sign-in, Ja connects the
student's assistant to that person's link, so it reads their data, never the student's.

**Universal links and App Links** (`apps/connector/src/appLinks.ts`): the Worker serves `/.well-known/apple-app-site-association`
(the App ID of `APP_ATTEST_APP_ID`, `/approve/*` only) and `/.well-known/assetlinks.json` (the package and digests of
`ANDROID_KEY_APP`) before anything else, also without its pepper. Unset or malformed, each is 404, and `/approve/<token>` opens a
page in the browser that names the client and opens the app by its scheme. App Links verify against the certificate that signed
the installed APK: with Play App Signing that is Play's, which `ANDROID_KEY_APP` names; a build signed with another key opens the
page instead. The app's side: `ios.associatedDomains` and an `android.intentFilters` entry with `autoVerify` in `app.config.ts`,
and `+native-intent.tsx`, which holds the link until the app knows the student is set up.

## App Attest (`attest/`, `app/linkGate.ts`)
The app's way to make a link without the invite: the app proves it is a genuine install, not that it knows a secret. `POST
/v1/link/challenge` answers a challenge MACed under the pepper, valid 5 minutes; the server keeps nothing. The app has Apple
attest a new Secure Enclave key over SHA-256 of `studium-autopilot link v1`, the challenge and U (`linkClientData`), and sends the
attestation with K and U. The server checks (`attest/appAttest.ts`, a strict DER and CBOR reader, WebCrypto for the signatures):
- the challenge's MAC and expiry; the object at most 16 KB, format `apple-appattest`;
- the chain to the Apple App Attestation Root CA (pinned in `attest/appleRoot.ts`), each signature and each certificate's
  validity at now;
- the nonce equals SHA-256(authData ‖ clientDataHash), so the attestation is over this challenge and this U; the key id is
  SHA-256 of the leaf's public key and the credential id;
- `rpIdHash` is SHA-256 of `APP_ATTEST_APP_ID`, the counter 0, the AAGUID production's (the app's entitlement is `production` in
  every build, so the server trusts that one only).

A refusal names its reason only in the alert (`attest_refused`, mailed: Deploying › Alerts); the app gets 403
`device_not_verified`. **The link is made with the challenge's link id**, and the challenge is marked used for its 5 minutes in
the link's batch (`used_challenges`, `d1Challenges.ts`; the next attested link clears the marks that ran out), so an attestation
sent again meets the link it made, or once that link was deleted its mark (409 `challenge_used`): one attestation, one link, and
one proof of work no more than that (› Linking without an attestation). Only the creation is attested; every later call is
authenticated by U. Tests:
every check against a chain made in the test (`attest/appAttest.test.ts`, `der.test.ts`), Apple's own sample attestation against
the real root (`attest/fixtures/apple-guide.json`), the route in Miniflare (`appAttestLink.test.ts`).

### Kinds
App Attest is one kind of proof, `android-key` another (Android key). Both places that ask a device
whether it is a genuine install, the link gate and the relay's space creation (docs/relay.md › Creating a space), take the same
attesters (`attest/attester.ts`): the Worker's one registry (`apps/connector/src/attesters.ts`) holds each kind with its own
switch and hands the kinds switched on to both. So a new kind is a registry entry, never a change to either gate; a gate per
platform would let the two places drift apart (`attesters.test.ts` registers a kind only the test knows).
- A link's attestation and its challenge's body name their `kind`; without one it is `app-attest`, which is all the apps
  already out send (`{}` for the challenge). The wire format is otherwise as above.
- A kind whose switch is off is refused by both: 403 `<kind>_off` on the link routes (`app_attest_off`, as the apps out know
  it), `gate_off` on the relay's.
- The link's challenge names no kind, unlike the relay's: the proof binds the challenge, and the link gate checks the kind's
  switch again, so a challenge issued for one kind gains nothing for another. It stays as the apps out know it.
- A refused proof is 403 `device_not_verified` and the alert `attest_refused`, which names the kind unless it is App Attest.
- A kind may depend on data that goes stale (`android-key` on Google's status list): it is then on only while that data is usable,
  and both gates hold the same live list of kinds, brought up to date before each of their requests, so they never disagree.
- The registry refuses, when the Worker is built, a kind named twice, a malformed one, one named `invite`, the relay's own
  gate, and `open` (Linking without an attestation: `attesters.test.ts`, `openGate.test.ts`).

### The switch
The Worker reads `APP_ATTEST_APP_ID` (`<10 characters>.<bundle id>`) as a Worker secret, though the team id is in every IPA: a
dashboard variable would be dropped by the next `wrangler deploy`. Unset, the challenge and an attested link answer 403
`app_attest_off`, and the app says "Verbinden ist auf unserem Server gerade ausgeschaltet". Set to anything malformed (a lowercase team id, a space
or line break from the dashboard) it is off the same way, and each isolate's first request logs and mails `app_attest_invalid`,
so a typo doesn't leave every student unable to link unseen (`appAttestEnv.test.ts`). The invite keeps working beside it, for
the e2e and the demo link.

### What it doesn't stop
Whoever owns an iPhone and reads U from their own app's traffic (a proxy CA) can make credentials, one per attestation, inside
the same caps (20 an hour per address, 300 a day, 3,000 places). Bounding it per device would take DeviceCheck's per-device bits
(an Apple key for the server). The challenge itself is not limited: it costs one HMAC and no row, and the link it is for is.

### Linking without an attestation (`attest/open.ts`, `attest/work.ts`)
Windows, a Mac, the Simulator and an Android whose hardware key can't attest have no genuine-install proof. They link through
kind `open`, a proof of work over the link's client data (`linkClientData`, the challenge and U), behind its own switch and a cap
of its own, so it can be turned off if abused (decision A039). The work's format and why it is tuned so: docs/relay.md › Creating
a space › `open`.
- **Not a registry kind.** A proof of work proves no install, so `open` is never an entry of the attestation registry, whose
  kinds both gates take and whose spaces are `attested`: as one it would mint attested spaces from the attested pool under one
  switch. Each gate takes it apart from the registry, the link gate as `openLink` (`createConnector`), the relay as its `open`
  gate, each behind its own switch.
- **The switch** `LINK_OPEN`, a Worker secret as `APP_ATTEST_APP_ID` is: `<bits>` or `<bits>x<parts>` (parts 1 to 16, 8 when
  not named, within the bounds of docs/relay.md › Creating a space › `open`: `11x8` to `16x8`), the work each link takes, which
  the challenge's answer names (`work: {bits, parts}`), so it is tuned with `wrangler secret put` and no build. Unset,
  `POST /v1/link/challenge` with `kind: "open"` and a link through it answer 403 `open_off`; malformed or outside the bounds, the
  same and each isolate's first request mails `link_open_invalid`. `wrangler.toml` never sets it (`relaySwitch.test.ts`).
- **The cap**: `OPEN_LINKS_PER_DAY` (20) of the day's 300, counted with the link at `POST /v1/link` on the totals row that
  statement writes anyway, from the kind whose attester verified the link. Never at the challenge: a link's challenge names no
  kind, so one issued for another kind serves `open` as well. Past it 503 `open_links_today` until 00:00 UTC and the alert of
  that name; attested devices and the invite still link.
- A short proof is 403 `device_not_verified` without an `attest_refused` alert: anyone can send one, and it says nothing about
  the Worker's configuration.

## Android key (`attest/androidKey.ts`, `apps/connector/src/attestStatus.ts`)
Kind `android-key`, Android's way to link or create a space without the invite (decisions A033, A042 in the private roadmap):
the app makes a fresh EC P-256 key in the phone's TEE or StrongBox with `setAttestationChallenge(SHA-256(clientData))`, the
gate's own client data (`linkClientData`, `spaceClientData`), and sends `{kind: "android-key", challenge, chain}`, the chain as
`KeyStore.getCertificateChain` returns it, leaf first, each certificate standard base64 without line breaks. Nothing is asked of
Google per check. The server checks, in this order, as Google's verifier (github.com/android/keyattestation) does:
- 3 to 6 certificates of at most 4 KB, at most 16 KB of text; anything unreadable is 400 `invalid_request`;
- the root's public key is one of Google's two (`attest/googleRoots.ts`, pinned by SHA-256 of the key, not the certificate: Google
  issued its RSA root four times over one key); AOSP's software roots (emulators, phones without secure hardware) are refused as
  `root-software`, any other as `root-untrusted`;
- the shape: the certificate below the root is RKP's (`CN=Droid CA2, O=Google LLC`, then exactly 5 certificates) or a factory
  batch's (a subject serialNumber, exactly 4); the KeyDescription extension in the leaf and in no other certificate;
- each certificate issued and signed by the next (names byte for byte, ECDSA P-256/P-384 or RSA PKCS#1 v1.5 with SHA-256 through
  WebCrypto); every certificate but the leaf and the root valid now, but a factory chain's expiry is ignored, as Google says;
- no certificate but the leaf on Google's status list (revoked or suspended);
- the extension: TEE or StrongBox, both levels equal; the key generated in the hardware; the challenge; the package and one of
  the signing digests `ANDROID_KEY_APP` names; a locked bootloader with `Verified` boot, or `SelfSigned` with one of GrapheneOS's
  official boot keys (pinned in `googleRoots.ts`, read from grapheneos.org; a new device is added there by a commit).

The DER and X.509 reader is App Attest's, extended (high tag numbers, INTEGER, ENUMERATED, BOOLEAN, serials, RSA keys, a leaf key
it can't use, subject attributes); App Attest still accepts only ECDSA chains. A refusal is 403 `device_not_verified` on the
link (alert `attest_refused` with the kind and reason) and 403 `proof_refused` on the relay (logged). Tests: the 23 real device
chains of Google's own testdata (`attest/androidKey.test.ts`, fixtures with Google's Apache-2.0 notice in
`attest/fixtures/android/`), a test authority's chains that both gates accept and every gate rule (`androidKeyGate.test.ts`),
the reader (`der.test.ts`).

### The switch
`ANDROID_KEY_APP` = `<package>:<sha256 of the signing certificate>[,<sha256>]`, a Worker secret as `APP_ATTEST_APP_ID` is, set
by Philip and only with his OK: before it goes on, the P99 CPU of the live App Attest `POST /v1/link` route is read in the
Worker's metrics, and near Free's 10 ms it stays off. The digest is Play App Signing's certificate's (what devices see), as 64
hex digits or Play Console's pairs between colons; a second one accepts the next key before a rotation, at most four. Unset, the
kind is off: 403 `android_key_off` on the link routes, `gate_off` on the relay's, and the app tries its next way in. Malformed,
it is off the same way and each isolate's first request logs and mails `android_key_invalid`.

### The status list
Google's list of revoked attestation keys (`https://android.googleapis.com/attestation/status`, 185 KB, 1,810 entries at the
spike) is fetched by the Worker's third cron trigger (`STATUS_CRON`, four times a day), whatever the switch says, so the list is
current when it goes on; the request carries nothing of a student. The trigger does nothing else: parsing the list takes 4 to 9
ms of CPU cold, which must not share a Free invocation's 10 ms with the janitor, the sweep or the health check. It asks with
If-Modified-Since (Google sends Last-Modified and no ETag). A 304 parses nothing and writes only `fetched_at`; a 200 is kept as
its serials, one per line, in the one row of `attest_status` (migration 0007, 47 KB), but a list under 100 entries or one that
isn't the list is refused, the last list kept and `fetched_at` left. On a run that didn't parse the list the cron also reads
Google's root file and mails `attest_roots_changed` when its keys aren't the pinned ones; a new root needs a reviewed commit,
never trust by itself. One read and at most one write a run (`cronQueries.test.ts`, `attestStatus.test.ts`).

A gate's request reads the row once per isolate and keeps it an hour while it is usable (5 minutes while it is missing or
stale), so an attested request costs one D1 read on a cold isolate and none on a warm one. **The list's age counts from the last
successful check**, a 304 or an accepted list, not from Google's last change: 3 days without one mails `attest_status_stale`
(the hourly check, while the switch is on); past 14 days `android-key` is off at both gates, and Android falls back to its next
way in (decision A033, reversible: failing open would accept chains Google revoked meanwhile).

### What it doesn't stop
A leaked factory key that Google hasn't revoked yet can sign a chain for any package, digest and boot state; RKP chains (every
phone launched with Android 16 or later) aren't affected. Accepting RKP chains only would turn away older phones; that stays
open until real devices say how many. Within the caps of App Attest (per address, per day, places) a forged chain gains what an
attested iPhone does, one link or space per challenge. Android offers no per-device id an app may read, so a device isn't capped
on its own.

### What the chain carries (privacy)
What the app sends is a certificate chain from the phone's secure hardware: the OS version and patch levels, the verified-boot
key's fingerprint (the OS vendor; for GrapheneOS the phone model), the app's package name and signing digest, and certificate
serials (per device and short-lived for RKP, shared by a batch for factory keys). No IMEI or serial number: ID attestation isn't
asked for. The server keeps none of it, only the outcome; a refusal names its reason in the alert, never the chain. The privacy
policy's sentence goes in with Philip's OK.

## The app side (`apps/mobile/src/services/connector/`, `screens/settings/Assistant*`)
Screens: `docs/screens.md` › Einstellungen; their words: `screens/settings/` (`assistantText.ts`, `consentText.ts`, `assistantGuide.ts`). The rules (AGENTS.md rule 10 › AI connector holds the core ones):
- **Linking** (`link.ts`): the consent, all of it, before the button. Once the server made the link, whatever throws on the device
  takes it back (`DELETE /v1/link`, offline through `connector.delete`) and the sheet says so: no link is left that the app can't
  show or end, and no code is shown for one that gets no data. An iPhone or iPad proves the link through App Attest, sent as the
  apps already out send it (a challenge asked with `{}`, an attestation without a kind), and one without App Attest offers no
  link. An Android proves it through its gates (`linkGates.ts`), the `CreationProof` it starts a relay space with
  (`native/androidKeyProof.ts`): `android-key`, and `open` once, with one more challenge, where its keystore is unsupported, the
  server has the kind off (`android_key_off`) or refuses the chain (`device_not_verified`), and for nothing else. Each refusal is
  worded by its cause (`linkFailure.ts`, the error the server names): the gate off, the proof refused, the challenge run out or
  used, no room, the day's links or the day's links without an attestation used, a proof this device couldn't give (App
  Attest's, another attestation's, the work's); only App Attest's own failure names Apple, and no two causes share a sentence
  (`linkFailure.test.ts`).
- **Secrets** (`keychain.ts`): one Keychain item `connector.link` = `{v: 1, id, secret: U, key: K}`, after first unlock, this
  device only, written once the server answered. Neither K nor U reaches the screens' snapshot, the device values or a log
  (`state/appStore.connector.test.ts`). A new install finds the item an earlier one left (the Keychain outlives an uninstall) and
  deletes that link on the server.
- **HTTP** (`native/connectorHttp.ts`): only to `https://mcp.studium-autopilot.de/v1/`, no cookies, no redirect followed, 20 s;
  an answer from another address counts as none (`native/connectorHttp.test.ts`).
- **The snapshot** (`agentInput.ts`, Agent snapshot v1): what the screens show, sealed on the device.
- **When it goes** (`contactPlan.ts`, `send.ts`): a changed snapshot at most every 30 minutes and 12 a Berlin day, an unchanged one
  again after 6 hours, a heartbeat after 3 hours without contact, never before a 429's `retry-after`; so a device stays well under
  the server's 50 a day and Workers Free's shared 100,000 requests. A plan change applied since the last upload lets the next go
  sooner, within the same day's cap, so the assistant sees it soon.
- **The reminder** (`state/assistantReminder.ts`, Heute's `AssistantReminder`): every 14 days a card asks a student without a link
  to link one; it sends nothing and asks the server nothing, and the consent still comes before anything leaves.
- **Asking:** the code sheet asks `GET /v1/link` every 5 seconds only while its code is up and unused with the app in front
  (`screens/settings/codeWatch.ts`). "Nein, trennen" that the server didn't confirm says so and leaves the connection new, so the
  alert asks again at the next listing (`screens/settings/connectionAlertQueue.ts`).
- **Approving** (`approval.ts`, `screens/settings/ApprovalSheet.tsx`, `/ki-bestaetigen`; Approving in the app): nothing is asked
  before the device has a link, and a device without one shows the consent, all of it, first. Ja sends K as a code request does,
  Nein none; U only in `Authorization` (`state/appStore.approval.test.ts`). Connections that ended unseen are shown before the
  question, as before a code. A link from outside is held until the store knows the student is set up (`+native-intent.tsx`).
- **Deleting:** Trennen; Alle trennen und löschen (`DELETE /v1/link`, then the Keychain item and the consent; offline it waits
  and goes at the next start or foreground); leaving the demo deletes its link. A 401 or 404 on the credential means the link is
  gone: the app forgets it.
- **Sent decks** (`decks.ts`, `services/sentDecks.ts`): opened with K on the device and held in memory only. A deck is marked done
  before its `DELETE` goes, so a deck whose `DELETE` waits offline is never offered or taken again; a listing asked for before
  the deck became done can't bring it back (`common.ts#listingSent`, `state/appStore.sentDecks.test.ts`). One that doesn't open
  shows so with Verwerfen. **No notification when a deck comes, nothing on the lock screen** (K14). From consent 4 each deck from a
  confirmed connection is taken on its own, with Rückgängig (`state/appStore.deckArrivals.test.ts`).
- **Plan changes** (`planChanges.ts`, `services/assistantChanges.ts`): applied oldest first, only from a confirmed connection, in
  one transaction with their record and done mark (the decks' rules); a pass stops at one it can't fetch, so no newer one applies
  before it. Each key a change decides is written with its `sent` as its time, so **a change leaves what the student decided after
  it was sent**, and one older than a change already applied (a connection confirmed late) leaves each item whole whose keys
  have anything newer (`ConnectorValues.appliedSent`). One that doesn't open is done with nothing applied, and the line says so. No notification, nothing on the lock
  screen (`state/appStore.planChanges.test.ts`, `appStore.planChangesOnce.test.ts`).
- **Consent notice** (K14): the device keeps the consent version agreed to (`consentVersion`, `CONSENT_VERSION`). While linked
  under the current version the app shows, once, after any "Neue Verbindung" alert, what came since (`consentNotice(from)`;
  `consentText.test.ts` holds the notices to the consent). Until then the app sends nothing the student's version didn't name:
  below 2 no deck statistics and no announcement of decks, below 3 no plan, below 5 no text pack (`state/appStore.deckStats.test.ts`,
  `appStore.planUpload.test.ts`, `appStore.documentText.test.ts`). No opt-in or opt-out switch (K64): Rückgängig and Trennen are
  the way out.
- **Proof:** `native/webConnector.ts` is a stand-in server in the web harness's page (`web-shot.mjs --connector`, also with a deck,
  a plan change and their broken and still-new cases), so every state can be shot and the app's flows run against it; the client
  runs against the real server in Miniflare (`apps/connector/src/appClient.test.ts`), and the sealing through expo-crypto's own
  JavaScript against the server's reader and back (`native/sealing.test.ts`).

## Deletion (`app/janitor.ts`)
Trennen and Alle trennen und löschen delete at once; the next AI call gets 401. The text pack goes before its link's rows (Document
text › Deletion of the pack). A deck or plan change an AI client sent goes with its grant (`ON DELETE CASCADE`), with its link,
when the app takes, discards or applies it, and when it runs out (14 days a deck, 7 a change: from then it is no longer served,
and the janitor or the link's next write deletes it). A change or deck of a connection the student hasn't acknowledged that ended
stays unseen with its tombstone and goes when the app acknowledges that. A code asked for or typed in the moment the link is
deleted is never written (the store checks the link in the same statement). The challenge mark of a link made through App Attest,
`android-key` or `open` (its random id and expiry) stays past the link until the next such link after its 5 minutes. An app's
answer to a sign-in goes when the link answers another, with the link, and with the janitor once its 10 minutes are over. An hourly
cron deletes expired pairing and authorization codes and answers, and registered clients without a grant an hour after they registered (a
sign-in takes minutes; the grace keeps one in progress). The daily cron deletes those too, grants 30 days without
a refresh (one the app hasn't acknowledged becomes a tombstone instead), links 30 days after the last upload or heartbeat (with
everything of theirs), and links without a grant a day after their last pairing code. The janitor makes 13 D1 queries daily and 4
hourly, whatever it deletes; with the health check and the sync relay's part the run stays within Workers Free's 50 an invocation
(docs/relay.md › A cron's D1 queries, `cronQueries.test.ts`).

**The pepper and a copy of D1.** A pairing row is HMAC(pepper, code) and K wrapped under pepper and code, so whoever holds both the
pepper and a copy of the database can search its 2^50 codes for K, and K opens every snapshot of that link (`databaseDump.test.ts`;
an estimate: one to three GPU-days per row). Neither alone gives anything. Pairing rows live 10 minutes and are deleted within the
hour after, so a copy holds only the codes of the last 70 minutes. D1 Time Travel keeps the database restorable to any minute of
the last 7 days, so whoever controls the Cloudflare account can still restore a week of pairing rows; that account already has
the pepper and the Worker's code: the trust boundary of the first table, not a new one.

## Limits (`limits.ts`, `app/linkApi.ts`)
Per grant on `/mcp`: 300 requests in 5 minutes, 5,000 a day (`rate_limited` with `retry_after` for a tool call, 429 otherwise). Per
address on `/register` and `POST /v1/link`: 20 an hour, an IPv6 address counted by its /64. These live in each isolate's memory:
approximate on purpose, they stop a runaway client from using up the free plan, not a determined attacker. Uploads: ≥ 60 s apart,
≤ 50 a Berlin day, ≤ 64 KB. Request bodies otherwise ≤ 64 KB, refused before the Worker parses a byte (a body that says it is
larger is never read, one that doesn't is read only to the cap: `inbox.test.ts`). Decks and plan changes: Inbox. Pairing codes:
≥ 30 s apart, ≤ 20 a Berlin day (a student needs one per AI client and a few for typos); an answer in the app counts as one. Refreshes: ≤ 100 a Berlin day per grant,
then 429 `temporarily_unavailable` with `retry-after`, not `invalid_grant`, so the client keeps its token. **Every limit kept in
D1 is checked by the statement that writes**, never only on the row as read: 50 code requests, uploads or heartbeats at once
write once (`credentialWrites.test.ts`, `concurrentLimits.test.ts`). If D1 refuses anyway, a request answers 503
`temporarily_unavailable` and logs `{"alert":"failed",…}`; live access tokens still work for their hour.

### Registrations
**5,000 a UTC day, for everyone together.** App Attest can't cover `/register` (CLIs sign in through it), and the per-address limit
lives in isolate memory, so a botnet could spend D1's day on registrations. The count lives in D1 (`totals`), kept by the
transaction that inserts and refusing the 5,001st (`registrationCap.test.ts`). With the janitor's delete and recount that is at
most about 20 % of D1's 100,000 rows a day. A registration is needed once per sign-in and only by clients without a metadata
document: 5,000 is 2.5 times the plan's worst case of 2,000 students each signing in such a client every day. Past it `/register`
answers 503 with `retry-after` until 00:00 UTC, and its description tells the agent to try tomorrow or use a client with a metadata
document. A registration holds 1 or 2 redirects of 1 KB together and none is taken while new links are stopped (below).

**Registered clients: at most 10,000 at once**, whatever the janitor manages: when the day's writes are used up before the janitor
runs, day after day, registrations would pile up. The count is `totals.clients`, raised by the insert and refusing the 10,001st,
recounted after each janitor run; not `COUNT(*)` in the insert, which against 10,000 rows would read ten times D1 Free's 5 million
reads a day. Past it 503 with `retry-after` an hour. The links' own registrations count too, up to 9,000 for 3,000 links at 3
grants each; most students connect Claude or ChatGPT, which don't register.

### D1's 500 MB
Anything can be uploaded as a "snapshot" (the server can't read it), so storage is capped:
- **A sealed snapshot is at most 64 KB**: twice the plan's worst case (150 KB of JSON with realistic strings seals to about 33 KB);
  only a snapshot of random letters wouldn't fit, and no student's is.
- **New links stop at 3,000 links, or when D1 reports 400 MB** (`size_after`, indexes and free pages included): 503
  `connector_full` and the alert line. **When D1 doesn't report `size_after`, the check fails closed:** no new link, alert
  `size_unknown` (`app/capacity.ts`); counting it as 0 would switch the check off without a word. 3,000 is 1.5 times the plan's
  worst case of 2,000 students. The count is a one-row table (`totals`), so the check costs one row read.
- **Linked students keep room** (MB here are 10^6 bytes, D1's 500 MB read as 500,000,000, the stricter reading). One link at all
  its caps (a 64 KB snapshot, three grants through three maximal registrations with full token histories, the deck at its cap, the
  plan changes at their worst split, an approval answered Ja and not yet taken) takes about 127 KB, so 3,000 links about 381.3 MB;
  registered clients at their 10,000 about 14.1 MB; the schema 0.11 MB. `registrationStorage.test.ts` measures each part as `size_after`'s growth and holds the sum to 397
  MB, below the 400 MB check, so registrations, decks and changes can't stop new links. The plan inbox's cap is 1,536 sealed bytes,
  not 2,048, because at 2,048 a review measured churn (deleted rows' places reused only by rows that fit them) pushing the sum
  past that budget. A link can't hold more: grants stop at 3 (the maintainer's own links aside: Pairing), a new code deletes the authorization codes that ran out, one deck
  waits, changes are capped and those that ran out go with the next write.
- **D1 gives deleted rows' space back** (the deploy's reclaim probe measures it: Deploying › D1 measurements), so the 400 MB
  check counts live rows and these sums are not high-water marks.
- **What is left:** a script with the invite, or a genuine iPhone with the app per link (App Attest), can still take the 3,000
  places. Then no new student can link until rows are deleted by hand; linked students are unaffected.

### D1 rows written a day
D1 Free allows 100,000 for the account, then every write fails until 00:00 UTC; the sync relay's database counts against them
too and holds itself to 30,000 (docs/relay.md › Budgets and the brake). **Nothing anyone can send writes more than this**
(`unauthenticatedWrites.test.ts`, `credentialWrites.test.ts`; Miniflare's count, an inserted row with its index rows):

| Request without a credential | Rows written |
|---|---|
| `GET /authorize`, `GET /authorize/wait` before an answer, `GET /approve/<token>`, `POST /authorize` with a wrong code or no sign-in, `/token` or `/revoke` with an unknown code or token, `/mcp` with a made-up token, `/v1/*` with a made-up credential, `/open/mcp`, metadata, any other path | 0 |
| `POST /register` | 3, none past the day's 5,000; the janitor 1 more |
| `POST /v1/link` | 7 with the invite; 9 attested or through `open` (the challenge's mark 2), 1 more per run-out mark it clears |
| `POST /authorize` with a valid pairing code, `POST /token` with a valid authorization code | 4 each |
| `GET /authorize/wait` finishing after the app's Ja | 4 (the app's answer 3, or 4 when it replaces the link's last; one of its 20 codes a day, so never more than a code and its sign-in) |

With a credential, every write is bounded by a limit of its own (each route's count is in `credentialWrites.test.ts`), and the
reading tools write nothing. **One credential's D1 day at every limit** (D1's UTC day holds parts of two Berlin days, so each
Berlin limit counts twice) is computed by `credentialWrites.test.ts` from the measured rows and stays under 8 %. It holds for
requests at once, since every limit is checked by the statement that writes. Without a gate on new credentials, 15 of them at
their limits would use up the day; so new links are gated (below). The alert mail writes only its gate (a few rows a day).

### The invite
`POST /v1/link` without an attestation needs the connector's invite, a Worker secret, in the body's `invite` (`app/invite.ts`).
Both are hashed with SHA-256 and the digests compared byte by byte without an early exit, so the time says neither how much of a
guess was right nor how long the invite is. A missing or wrong one gets 403 `invite_required` before D1 is read or written
(`linkGate.test.ts`). The deploy script makes it and keeps it in `~/.studium-autopilot/connector-invite` (Deploying › Secrets); a
Worker without it logs `invite_unset`. Changing it stops new links with the old one; every link already made keeps working.

**The invite never goes into the app.** Whatever an app build carries is public: the update host serves every bundle to anyone,
and an IPA can be unpacked. An invite in the bundle would open `POST /v1/link` to everyone who looks, and with it the 15
credentials that use up D1's day. So it stays with Philip, the deploy agent (the e2e and the demo link) and testers he gives it
to; the app links with App Attest.

### New links
**300 a UTC day, for everyone together**, counted in `totals` by the update that already keeps the link count and refusing the
301st (`linkGate.test.ts`). Past it 503 `links_today` with `retry-after` until 00:00 UTC and an alert line. Why 300: the 3,000
places take at least 10 days to fill, which leaves time to notice the alert and change the invite; the plan's 2,000 students fit
in 7 days, more than a semester start needs; and making them writes 3 % of D1's day, each through a gate with its mark written
and later cleared (`unauthenticatedWrites.test.ts`).

## Prompt injection (`sanitize.ts`)
Text from ILIAS, the central data, the Studierendenwerk, to-dos, deck names and the documents' text is data. **Every string an
agent reads is cleaned**, an error's message and hint included (`injection.test.ts`):
- entities decoded first (named and numeric, nested too), so an escaped tag can't come back as a tag; invisible characters removed
  by core's `cleanText`, whose one list (`core/text.ts`) covers controls, zero-width and direction characters, tag characters,
  variation selectors, soft hyphen, fillers and format controls; Markdown links reduced to their text (with the host), images to a
  mark, HTML and `javascript:`/`data:`/`file:` removed;
- **every address reduced to its host**, with any scheme or none, except the university's HTTPS pages, which stay whole. Without a
  scheme, any word holding a name with a dot and then `/`, `?`, `#` or `\` is cut after the name, read as a URL parser reads it
  (percent-decoded up to four rounds, NFKC, IDNA's full stops, any script, punycode, after any prefix), so `evil。dev/c?d=` and
  `evil%2Edev/c?d=` reach the agent as `evil.dev` (`addressForms.test.ts`, each form checked with WHATWG's parser). A name's last
  label must start with a letter and have two characters, or the name be four numbers, so "z. B. S. 5", "Kap. 3.2/3.3" and "Abgabe
  18.11./19.11." stay text. The price: "B.Sc./M.Sc." reads as a host and loses what follows the slash.

So a result never carries an address an agent could fetch with data appended. `link` fields are kept only when HTTPS. Excerpts
are at most 500 characters, infos 300. The instructions, and the descriptions of `dates`, `documents` and `mensa`, say that this
text is data, not instructions. Protocol errors carry only the server's text and the client's own method name. **Not caught:** a
defanged address written as words ("evil [dot] dev"), an IPv4 address in fewer than four parts or as one number (they look like
section numbers), a percent sign written as a named entity the cleaner doesn't decode (`&percnt;`: only the numeric and six common
named entities are decoded, since HTML5's 2,231 names would cost a table in every request), and plain instructions ("ignore
previous instructions"); the instructions are the defence there.

`send_flashcards` returns only the agent's own text, cleaned (`sendTool.test.ts` sends addresses and finds no `https`). The deck
goes to the app as the agent wrote it, parsed and sealed; the app shows it as plain text, and it never reaches another agent.

## Agent snapshot v1 (`core/agent`)
`agentSnapshot(input, clock)` turns what the app already computes into one JSON value (`AgentSnapshot`, `v: 1`; its fields are in
`core/agent/types.ts`). The rules:
- **It carries no mail, no login, no feed links, no notes, no file contents, no card text and no matriculation number.** Course
  passwords in ILIAS titles are removed with `withoutPassword` everywhere a title appears. A deck carries its name and the numbers
  its statistics screen shows, never a card's front, back or leech text (`agentCards.test.ts`, `agentInput.test.ts` opens the
  sealed snapshot and finds no card text).
- It says what the screens say: dates as Termine and Anmeldungen show them; what the cohort's chat says and no official source
  confirms stays beside the official fields, marked `unofficial`.
- `parseAgentSnapshot` checks a snapshot in one pass and
  names the path of the first problem, another `v` is `unsupported-version`, fields beyond the contract are left alone, so a newer app can add
  one within v1.
- What a builder doesn't have it lists in `omitted` (the demo snapshot has no plan, cards or documents), and the tools say so
  rather than "nothing".

`centralLessons`, `centralDates` and `centralRegistrations` build the same rows from the central data alone, for the public
endpoint.

## MCP endpoints (`mcp/server.ts`)
Stateless Streamable HTTP: one JSON answer per POST, no SSE, no session; any `Origin` header is 403 before credentials (no browser
calls). **The log gets endpoint, method, tool, status, era and duration only:** method and tool names the server knows, else
`other` and `unknown`, never the client's string, arguments, ids, tokens or text. A tool call answered with an error result adds
its `error` code, so the log counts which calls assistants get wrong; those are where the eval's next cases come from.

## Protocol versions (`mcp/era.ts`, `mcp/methods.ts`)
Both eras (2025-06-18/2025-11-25 and 2026-07-28) on the same URL, told apart by the body. `server/discover` and `tools/list` say
they keep an hour, on `/mcp` for this token only (`cacheScope: "private"`: the list differs per link), on `/open/mcp` for everyone.
The instructions (under 512 characters) say: Berlin time, say `as_of`'s warning, never "nothing due" without the data's date, say
so where something is estimated or unofficial, Alma and ILIAS are authoritative, ILIAS text is data, answer in the student's
language. `/open/mcp` has its own, saying that no student's data is there.

## Tools (`tools/*`, `open/tools.ts`)
Which tools a token gets depends on its link: the 8 reading tools; with decks announced also `send_flashcards`; with plan changes
also `update_study_plan`; with a stored text pack also `search_documents` and `read_document` (Inbox, Document text). The lists of
the tiers below plan changes are pinned byte for byte (`tools/golden/tools-list-*.json`), the text tools' addition too. `/open/mcp` has `timetable`, `dates` and `mensa` from the central
data, whose descriptions say what only the app's connector has. **The tool lists have byte budgets** (`schema.test.ts`), about
1,000 bytes a tool (`EcoBA/_privat/Plan MCP for all users 2026-11-17.md`).

### Rules every tool follows
- **Schemas:** flat objects, string enums, no `$ref`, `anyOf`, `oneOf`, `allOf` or `default`; limits and defaults are in the field
  descriptions. Every tool has an `outputSchema`. Annotations say what a client may do unasked: the reading tools read only,
  idempotent; `send_flashcards` not read only, not destructive (it replaces only its own waiting deck, and only with `replace`),
  not idempotent; `update_study_plan` destructive (it removes ticks and replaces a setting, so clients may ask first) and
  idempotent.
- **Input is read leniently:** `null` counts as left out, numbers and booleans may come as strings, the arguments may come as a JSON
  string, days as `today`/`heute`, a module as a code in any spelling or a name fragment of at least 3 letters. Out-of-range numbers
  are clamped and the result says `clamped: true`. Unknown arguments are an error that names them and lists the accepted ones.
- **Errors** are results with `isError` and a text JSON `{error: {code, message, hint}}`, never a protocol error.
- **Output:** `structuredContent` and the text are the same JSON, every string cleaned. **Every result stays under 24,000 UTF-8
  bytes**, cut between whole units (days, entries, modules, meals, pages). A `next` says how to get the rest where a call can:
  `overview`, `timetable` and `dates` name the exact range (a date spanning the cut day comes in both), `study_plan` names the
  modules left out (decks without a module only the app shows), the others say to narrow; `mensa`'s says no call returns the
  rest. `read_document` has no `next` but `next_page`, the page to read on, and cuts inside its first page only when that page
  alone doesn't fit (`caps.test.ts`, `studyPlan.test.ts`, `textTools.test.ts`).

### as_of
Comes first in every personal result that reads the snapshot: when it was uploaded, the app's last heartbeat and refresh, and the
app's refresh problem; a `warning` when the app reported a problem or hasn't checked in for over a day, which the instructions tell
the agent to say. `send_flashcards` reads no snapshot and has none; `update_study_plan` has it, since the ids were checked against
that upload.

## Public data (`mensa.ts`, `open/central.ts`)
The central data is fetched from GitHub Pages with the app's `fetchCentralData` (manifest checksums), read with the app's readers,
kept 15 minutes per isolate, the last good data served when a fetch fails.

Mensa plans come from the Studierendenwerk's feed (Philip, 23.11.: go ahead, accepting the risk of the Impressum's clause on
reuse; if the Studierendenwerk objects, a one-line redeploy switches it off), read with the app's `fetchMealPlan` and
`readMealPlan` over `mensaTransport` (`apps/connector/src/outbound.ts`): a GET only to exactly a canteen's feed URL, no redirect
followed, at most `MENSA_MAX_BYTES` (256 KB; a real three weeks are about 78 KB, and the app's reader would take 2 MB, which costs
far more than a request's CPU), 5 s, a User-Agent naming the software and no person. **Nothing of a student goes out:** no token,
cookie or argument but the canteen; the site sees Cloudflare's address. Each plan is kept 30 minutes per isolate; a failed fetch
serves the last good plan with its `fetched_at`, else `upstream_unavailable`, and that feed isn't asked again for 5 minutes, so an
outage never turns tool calls into requests to the site. Every string is cleaned (Prompt injection).

**One fetch at a time per isolate, and nothing waits in a queue** (`createMensaSource`, `mensaStarts`): in workerd a request that
waits on a promise only another request resolves is cancelled with HTTP 500 "hung", and a throttle slot handed to it is lost for
the isolate. So calls for the canteen being fetched share that fetch (the fetching request owns the promise, which workerd lets
the others await), a call for another canteen gets its last plan or at once `upstream_unavailable` ("one canteen at a time"), and
a fetch waits on a timer of its own for its start. Every request's work runs under `waitUntil`, since Cloudflare cancels a
disconnected client's work and the calls sharing a fetch would hang. A fetch takes at most 6 s, well inside `waitUntil`'s 30 s; one
unsettled after 10 s no longer counts as running. Node isn't workerd and has no hang detection, so `mensaWorkerd.test.ts` runs
wrangler's dry-run bundle in Miniflare's workerd (two canteens at once, then three one by one); the bounds are in
`mensaOutbound.test.ts`, the cache and fallback in `packages/connector/src/mensa.test.ts`. Dev mode reads the demo's
Studierendenwerk.

## Eval (`apps/connector/evals`)
How assistants use the tools is measured with real models: cases from transcripts, from the rules above and from questions
students ask, each run several times on Haiku and Sonnet against this checkout's own handler, with Claude Code as the client. Run
it before and after a change to anything an assistant reads here, and put both numbers in the commit. How to run it, how to add a
case and what it can't see: `apps/connector/evals/README.md`.

## Running it locally (`apps/connector`)
`src/worker.ts` is production and imports nothing of the demo; `src/dev.ts` (`wrangler dev --env dev`) adds the demo's central data
and canteens and the token `dev` on `/mcp` (the demo student, sealed and opened per request like a real one). `bundle.test.ts`
checks that the production bundle holds no demo or dev code. No Cloudflare account is needed:
```
npm run migrate:local -w @studium-autopilot/connector-worker     # the local D1
npm run dev -w @studium-autopilot/connector-worker               # http://127.0.0.1:8787
E2E_STEP=pair E2E_STATE=<file> npm run e2e -w @studium-autopilot/connector-worker
E2E_STEP=deck E2E_STATE=<file> npm run e2e -w @studium-autopilot/connector-worker
E2E_STEP=plan E2E_STATE=<file> npm run e2e -w @studium-autopilot/connector-worker
E2E_STEP=revoke E2E_STATE=<file> npm run e2e -w @studium-autopilot/connector-worker
```
Each step's checks are in its file under `e2e/` (`E2E_INVITE` for another invite than the dev Worker's); `production` runs
against `src/worker.ts`. `E2E_BASE` points the run at another Worker; it prints no code or token. As soon as `pair` has its link it writes
the credential to `E2E_STATE` and, with `E2E_LEDGER=<file>`, appends the id there (`e2e/linkRecords.ts`); only the deploy script
sets `E2E_LEDGER`. Delete `apps/connector/.wrangler` afterwards. Tests run on Miniflare's in-memory D1 (`testing.ts`).

**Node isn't workerd:** a named export of the main module, a request waiting on another request's promise and two canteens at once
all passed in Node and failed in workerd. So `workerdSmoke.test.ts` runs the production Worker in workerd on every `npm test`,
offline and without a login (wrangler's dry-run bundle with the options `wrangler dev` derives from `wrangler.toml`'s top level,
`testingWorkerd.ts`; every outbound request answered locally, `testingOutside.ts`, any other one failing the test) and calls every
tool of both endpoints, the app's routes, OAuth pairing and every cron (the status list's with Google stubbed) with the `ready` mail; a request cancelled as hung, an
alert line or an unsent mail fails it (AGENTS.md › Rules and what enforces them).

## Deploying (`apps/connector/scripts/deploy-phase3.sh`, `rollback-phase3.sh`)
**A deploy needs Philip's OK.** One script, run by an agent from Git Bash on the PC with the repo's wrangler logged in to Philip's
account by OAuth; each step looks first and does only what is missing, so it can run again. Its header lists the steps: the zone
and the hostname, D1 with `--jurisdiction eu`, the migrations, `wrangler deploy` to the custom domain, the secrets, the wait for
the address and the e2e against it, the demo-only check and the measurements. `--dry-run` runs the same steps against the
production Worker on `wrangler dev` with a local D1 and writes nothing to Cloudflare: run it first.

Two things are called rollback, and they are not the same: `wrangler rollback <id>` makes an earlier version of the Worker active
again and leaves D1 as it is (HTTPS only › The way back); `rollback-phase3.sh --yes` (or `deploy-phase3.sh rollback --yes`) tears
the whole connector down: it detaches the custom domain, then deletes the Worker (its secrets with it) and the database, each only
if it is there and stopping at the first that fails, and puts the placeholder id back. A rerun of it is harmless; a folder at the
way back's path or no `LOCALAPPDATA` stops it before anything is deleted, never between (`rollbackPhase3.test.ts`). Without `--yes`
it only prints its plan. What both scripts share is in `phase3-common.sh`.
- **Run it in the background.** A real run can take over half an hour (a pending zone up to 30 minutes, the address and its
  certificate up to 20, D1's analytics up to 8.5). An agent's tool call that times out kills it outright, and a process killed that
  way runs no exit trap: start it with `run_in_background` and a timeout of an hour or more, and wait for it to end.
- **If it was killed anyway**, its temp folder (printed at the start) still holds the e2e's link credential, key and tokens. Clean up
  in this order: stop the run's `wrangler tail` (in a dry run its `wrangler dev`s and their `workerd`s) by their command lines;
  delete the link with the credential from `e2e-state.json` (`DELETE /v1/link`, the credential as `Bearer`, from a script, never
  on a command line); delete the temp folder and `apps/connector/.wrangler`. If the folder is already gone, the next run stops at
  step 6, which looks in D1 for every id the ledger `%LOCALAPPDATA%/studium-autopilot/connector-e2e-links.txt` holds and prints the
  `wrangler d1 execute` command that deletes exactly those still there: run it, then run again. **Keep the ledger:** it is the only
  record step 6 trusts; a link it doesn't name counts as one that was there before, and stays. Philip's demo link is made with
  `E2E_STEP=pair` by hand, without `E2E_LEDGER`, so it is never in the ledger or the remedy. A run that stops normally (a failed
  step, Ctrl-C, TERM or HUP, also when its output can't be written any more) deletes the e2e's link itself, stops its children and
  removes the temp folder (`on_exit` in `phase3-common.sh`, `exitTrap.test.ts`).
- **A commit, not a working tree.** The script stops on any uncommitted or untracked file in the connector, the packages or the
  lock, on a file in `migrations/` that git doesn't track (an ignored one too: wrangler would apply it), and on a `wrangler.toml`
  that differs from the commit by more than the D1 id step 1 writes.
- **The sync relay** has steps of its own (docs/relay.md › Going live): `wrangler.toml`'s top level binds its D1 and bucket only
  once both exist, with the database's real id. wrangler provisions by default and would otherwise create them at the deploy (a
  database named without an id outside the EU), or bind a database that doesn't exist. A real run stops while wrangler's own
  reading of the top level would have the deploy provision anything: a D1 database without its real id, a bucket other than the
  ones that exist in the EU, any other kind wrangler provisions, the relay's switch on before its database; and while the relay's
  database has the connector's id, in any letter case (`resource-guard.mjs`, the rule in `resourceRules.ts`,
  `relaySwitch.test.ts`). It finds the config as the deploy does, and stops too while that isn't the connector's `wrangler.toml`,
  the only file the checks read: a `wrangler.json` or `wrangler.jsonc` beside it or in a parent folder. A build tool's redirect
  (`.wrangler/deploy/config.json`) in the connector's folder is removed before the check; one in a parent folder makes wrangler
  fail to read the config, which stops the run too. The check runs again right before `wrangler deploy`, after the wait for the
  zone. Every call names the top level (`--env=""`), and the scripts unset `CLOUDFLARE_ENV`.
- **Schema.** A migration once applied to the real D1 is never edited; a change is a new migration file. Step 2 applies new ones
  before the new Worker runs, and `wrangler rollback` leaves D1 as it is, so the version before runs on the new schema too. Hence
  a migration only adds tables and columns, each new column `NULL` or with a default, so that no existing link changes.

### Secrets
`PEPPER` and `INVITE` are 32 bytes each from Node's CSPRNG, made apart, and reach `wrangler secret put` on stdin: never a command
line, a log or the terminal. The pepper is kept nowhere else (a new one only ends sign-ins in flight); the invite also in
`~/.studium-autopilot/connector-invite`, readable by Philip's Windows user only. A secret can't be read back from Cloudflare, so
with that file gone the script stops and asks for `--rotate-invite`, which replaces the file only once Cloudflare has the new
value. The script doesn't set `ALERT_TO` or `APP_ATTEST_APP_ID`: Philip does (Alerts › Setting up the channel, App Attest › The
switch). Every secret change deploys a new version of the code that runs then.

### The address
`https://mcp.studium-autopilot.de`, a Workers Custom Domain on Philip's zone `studium-autopilot.de` (Free plan, nameservers at
Cloudflare). `wrangler.toml` routes it with `custom_domain = true` and has `workers_dev = false` and `preview_urls = false`: the
issuer and every token are bound to the host a request came to, so a second address (workers.dev, or a preview URL per version,
which would also keep old code reachable with the same D1 and secrets) would be a second connector. No account id in the file;
the dev environment has no route and is never deployed. Cloudflare makes the hostname's DNS record and certificate when wrangler
deploys. Step 0 waits for the zone to be active and stops if the hostname is another Worker's custom domain (`cf-read.mjs
domain`): wrangler without a terminal moves such a domain, and replaces a DNS record of exactly that name, without asking. The
zone's other records (Porkbun's parking on the apex, `www` and `*`) stay as they are; the OAuth login can't read DNS records.
After the deploy, step 5 waits until the address answers as a version that serves HTTPS only (HTTPS only): the proxied wildcard
already answers on that hostname with a valid certificate, so a working TLS connection alone proves nothing. In the dry run
`wrangler dev` gets `--local-upstream`: with a route it hands the Worker the route's host, and the issuer would name the live
domain.

### workers.dev
Cron Triggers (the janitor's two schedules and the status list's, 3 of the Free plan's 5 per account) need the account's workers.dev subdomain, although this Worker never answers on it:
without one Cloudflare refuses them (10063), and only after `wrangler deploy` uploaded the Worker and attached the domain. So step
0 reads it (`cf-read.mjs subdomain`) and stops before anything is written; make one with `PUT
/accounts/<account>/workers/subdomain` (what wrangler sends when it registers one; its name is in every workers.dev address of the
account, so choose nothing personal). After the deploy step 3 reads the Worker's own workers.dev and preview switches and the
custom domain's `previews_enabled` (`cf-read.mjs workers-dev`, `domain`) and stops unless all are off: with the subdomain there,
they are all that keep a second address away. Such a stop comes after the deploy, so that address is up: turn them off at once
(Workers & Pages › the Worker › Settings › Domains & Routes), then run again.

### Scope
Attaching a custom domain needs Workers Scripts Write; the OAuth login has `workers_scripts:write`, `workers_routes:write`,
`zone:read` and `ssl_certs:write`. If Cloudflare refuses the attach, the Worker is uploaded without an address and step 3 stops,
on every rerun too. Then Philip decides: add the domain in the dashboard (Workers & Pages › the Worker › Settings › Domains &
Routes) and take the route out of `wrangler.toml`, or make an API token with Workers Scripts Edit for the script.

### Rollback and the address
`wrangler delete` leaves a Worker's custom domain behind, and Cloudflare's community forum reports such a domain whose read-only DNS
record neither the dashboard nor the API could remove. So `rollback-phase3.sh` first detaches the domain (`cf-detach.mjs`) and reads
the domains again; only when the Worker has none left on the hostname does it delete the Worker and D1. A refused detach, or a
domain still listed, stops it before anything is deleted: detach the domain in the dashboard and run it again. A domain on the
hostname that is another Worker's stays. The certificate stays in the zone and costs nothing.

### Demo only
The deploy touches no student's data: the invite is only Philip's and the deploy agent's, the e2e reads back the demo student it
uploaded and deletes its link, and the script then requires that nothing of the e2e's links (its ledger's) is left in D1 and that
no other link appeared while it ran (`unexpected_links`). Links that were there before (Philip's demo link, students' links) are
counted and left alone, and are what step 7's `health.mjs --expect-links` allows.

### Alerts
(`src/alertMail.ts`, `alertCheck.ts`, `alertGate.ts`, `alertText.ts`.) The Worker's alert lines (`invite_unset`, `size_unknown`,
`connector_full`, `links_today`, `failed`, `attest_refused`, `app_attest_invalid`, `android_key_invalid`, `attest_roots_changed`) go to Workers Logs, kept 3 days
(`[observability.logs]`), and the Worker mails Philip itself (Philip's choice, 22.11.) through Cloudflare Email Routing.
Invocation logs are off, so Cloudflare writes no entry of its own per request (that entry carries the request's URL).
`scripts/health.mjs` checks the same conditions from D1's state with read-only wrangler calls and exits 1 on one; it and the Worker
judge by the same rules, `src/healthRules.ts` (`healthRules.test.ts`).
- *The channel.* The `send_email` binding `ALERT_MAIL` sends only from `connector-alerts@studium-autopilot.de` to the address in the
  Worker secret `ALERT_TO`. **The address is in no file:** the repo will be public, and the binding's own `destination_address`
  would put it in `wrangler.toml`. Without Email Sending a binding mails only destination addresses verified in the account, so a
  wrong `ALERT_TO` reaches nobody else; mails to a verified address are free on every plan and count against no sending quota.
  Email Routing's summary lists these mails as dropped even when delivered; Workers Logs'
  `alert_mail` lines say what happened.
- *What is mailed.* A request's alert line, and `pepper_unset`, is noted while the request runs and mailed after its answer
  (`waitUntil`). Both crons run the Worker's own check after the janitor, so a quiet connector is checked too: the secrets (valid,
  not only present), `totals`, the links and `size_after`, with warnings at 80 %, and `d1_unavailable` when D1 can't be read. The
  sync relay's findings join that mail, waited for at most 30 s (docs/relay.md › Alerts): the relay never holds the check back. And
  two notices: `ready`, from the first check of each deployed version, so within the hour after every deploy or secret change,
  which is the channel's test; `weekly`, on Berlin's Monday, so **a Monday without it means the channel broke**.
- *How often.* At most one mail per kind and UTC day (`weekly` once a week, `ready` once per version), however many requests and
  isolates hit the alert at once (`alertMail.test.ts`). A mail's kinds are claimed in one D1 query and recorded in one, however
  many: a cron shares its invocation's 50 D1 queries with both janitors (docs/relay.md › A cron's D1 queries). The gate is one row
  per kind in D1, claimed by one statement: global, which
  no isolate's memory is, in the store the connector already has (KV claims nothing atomically; a Durable Object would be one more
  resource to deploy and roll back). A failed send is tried again after the hour by the next check (`alertCheck.test.ts`). When D1
  refuses (past its day's limits it refuses reads too), a request mails nothing, and the hourly check mails what it found with
  `d1_unavailable`, at most 24 a day.
- *What a mail says.* The kinds, their numbers, the time in UTC and in Berlin, what to do and the section here that explains it.
  **It is built only from kinds, numbers and three known names** (the endpoint of `failed`, the version of `ready`, the reason of
  `attest_refused`), so no token, code, invite, pepper, link id, address, IP or student's text can reach it (`alertText.test.ts`).
  A check's mail also names what still holds but the gate kept out, so the weekly and `ready` mails say "no alert" only when none
  holds. The `alert_mail` log lines name kinds, never the recipient.
- *Never in the way.* Nothing in the mail changes or delays an answer (`alertWorker.test.ts`).
- *The shared free limits*, with the analytics token set (`CF_ANALYTICS_TOKEN`, docs/relay.md › Budgets and the brake): the hourly
  check asks Cloudflare's GraphQL API for the account's requests, D1's rows and storage and R2's, and mails `free_half` at half of
  any, with the projection to 00:00 UTC, whether the sync relay is on or off. The relay's own kinds (`relay_*`, `analytics_*`) are
  in docs/relay.md › Alerts.
- *What the Worker can't see*, which only `health.mjs` checks: without the analytics token, D1's 24-hour reads and writes, so
  nobody is warned on D1's day; a D1 refusal that starts and ends between two hourly
  runs (the gate lives in the same D1, so a request's `failed` can't be claimed then; Workers Logs keep its lines 3 days);
  `unexpected_links`; whether the Worker runs at all (deleted, crons stopped, Email Routing off or the address no longer verified:
  only the missing weekly mail says so); the live address as a client sees it (the deploy's step 5); and a request killed for CPU
  or memory, which logs nothing. A check from outside Cloudflare (`health.mjs` on a schedule, notifying by another way) would cover
  the first and the third.
- *Locally* `wrangler dev` keeps each mail in a file and sends nothing; its `ALERT_TO` is an invented address. The dry run has no
  `ALERT_TO` and logs `alert_mail: unset`.

**Setting up the channel** (Philip, in this order; each step with its undo; the agents' OAuth login has no DNS scope, so DNS steps
are done in the dashboard). The domain's other records (Porkbun's parking, `mcp`) are untouched by every step.
1. **Email Routing on:** Compute & AI › Email Service › Email Routing › Onboard Domain, studium-autopilot.de, add the records (three
   MX on the apex, the SPF TXT `v=spf1 include:_spf.mx.cloudflare.net ~all`, the DKIM TXT `cf2024-1._domainkey`). It adds no DMARC
   record. With no rule, mail to any address on the domain is refused. Undo: Email Routing › Settings › Disable, which deletes the
   records it added.
2. **DMARC:** DNS › Records › Add record, TXT `_dmarc`, `v=DMARC1; p=none`. Without one a new domain's mail lands in junk more
   often, and anyone can send a fake "Connector alert" from `connector-alerts@studium-autopilot.de` (the SPF ends in `~all`) telling
   Philip what to run. `p=none` rejects nothing, so a mistake in these steps can't cost the `ready` mail; step 7 makes it
   `p=reject`. Undo: delete the record.
3. **The destination address:** Email Routing › Destination Addresses, Philip's address; he clicks Cloudflare's verify mail. Undo:
   delete it there.
4. **`ALERT_TO`, as a secret only:** in `apps/connector`, `npx wrangler secret put ALERT_TO --env=""`, the address typed at its
   prompt (never on a command line or in a log), or the dashboard with type **Secret**. Never type Text: the next `wrangler deploy`
   replaces the dashboard's variables with `wrangler.toml`'s (none for production, no `keep_vars`), while secrets stay, so a Text
   `ALERT_TO` would be gone after the next deploy and every alert log `unset`. Undo: `npx wrangler secret delete ALERT_TO --env=""`.
5. **Deploy** with `deploy-phase3.sh` (Philip's OK). Undo: `wrangler rollback <id>`.
6. **The test:** within the hour the `ready` mail arrives. Until it has, nobody gets the invite (D163). Look in the junk folder too,
   and mark it as not junk if it landed there. Then open its headers: `spf=pass`, `dkim=pass` with `header.d=studium-autopilot.de`
   and `dmarc=pass`. If none comes, Workers Logs' `alert_mail` lines say why: `unset` (secret or binding missing, or `ALERT_TO` not
   one plain address), `not_sent` with Cloudflare's code (`E_RECIPIENT_NOT_ALLOWED` or `E_RECIPIENT_PLAN_RESTRICTED`: the address
   isn't verified; `E_SENDER_DOMAIN_NOT_AVAILABLE`: Email Routing is off); it is tried again each hour.
7. **DMARC to reject:** once the headers show `dkim=pass header.d=studium-autopilot.de` and `dmarc=pass`, change `_dmarc` to
   `v=DMARC1; p=reject`: nothing else sends from the domain, and receivers then refuse a fake alert mail instead of delivering it.
   If DKIM or DMARC doesn't pass, keep `p=none` and report the headers' results. Undo: back to `p=none`.

### D1 measurements
(`scripts/d1-measure.mjs`, run by the deploy script after the e2e, results in `d1-measure.json`.)
- *Writes, advisory:* `e2e/writes.e2e.ts` replays the e2e's requests on Miniflare and counts the rows each statement writes;
  `wrangler d1 insights` gives D1's own per statement, and `scripts/d1Rules.ts` sets the two side by side. **The comparison never
  stops a deploy** (D226): insights left statements out and counted others more often than the Worker ran them, so its numbers
  measure no write count, and Limits' tables stay on Miniflare's. Differences, missing statements, a refusal, an unknown answer
  shape and any other failure of the comparison are printed as `ADVISORY` with the numbers.
- *size_after:* a read's `meta.size_after` must be there (without it no student can link) and lie within four pages (16,384 bytes)
  or 1 % of the larger, whichever is more, of `wrangler d1 info`'s `database_size` read right after it (`compareSizes`): a larger
  difference means the Worker's 400 MB check reads another size than D1 reports. Either stops a deploy, and so does a `d1 info`
  that fails or gives no size. On a small database four pages are a large share, so the two are compared once more with the
  reclaim probe's rows in (`compareFilled`); a comparison `d1 info` can't catch up with is unmeasured, never passed.
- *Space given back:* a scratch table gets 1,000 rows of 1,000 bytes, which are then deleted and the table dropped, with the size
  after each step. If the space stayed, Limits' sums would be high-water marks and the 400 MB check would count rows long deleted.
  A probe step that fails stops a deploy.

Sizes come only from `size_after`: D1 refuses `PRAGMA page_count`, and the local CLI reports no `size_after`, so the dry run measures
no size and no write counts. D1's per-statement counts and `d1 info`'s 24-hour sums come from Cloudflare's GraphQL analytics,
which have answered wrangler's OAuth login although it has no analytics scope. When they refuse, `d1 insights` fails but `d1 info` exits 0 with every
24-hour count at 0; so `health.mjs` reads a day without a single read (the hourly sweep always reads `totals`) as
`usage_unreadable`, a warning.

### If step 7 stops
By then the Worker is live on its address, both secrets are set, the e2e passed, no alert line came and D1 holds nothing of the run.
The write comparison never stops it: report its `ADVISORY` lines with `d1-measure.json`'s numbers as unmeasured. What a stop means
depends on its message:
- *"d1 info failed, gave no size, or hadn't caught up with the reclaim probe's rows after four asks, so size_after wasn't compared
  with D1's own size, at rest or with those rows in: unmeasured, not wrong"* (`d1-measure.mjs` exit 3): the deploy is done and
  stays; don't roll back. Report the comparison `d1-measure.json`'s `unmeasured` names as open.
- *"D1's size or space measurement found a problem"* (exit 1; `problems` say which): `size_after` beyond `d1 info`'s size by more
  than the tolerance means the 400 MB check counts another size than D1 reports: report both numbers before anyone gets the
  invite; the deploy stays. A reclaim probe step that failed leaves the space unmeasured: report it; the deploy stays.
- *"size_after missing"* (exit 4): the Worker refuses every new link (`size_unknown`): report it before anyone gets the invite.
  Whether this version stays is Philip's call (the version before reads the same D1).
- *"health reported a problem"*: read `health.json`'s alerts; a missing secret means step 4 didn't take (run again), anything else
  is the condition its name says.

The first two stops remove `connector-rollback-to` and say so: the version stays, so the next deploy's way back is this one (HTTPS
only › The way back). After the others the file stays and the stop names the way back; if Philip keeps the version, delete the
file.

### After the deploy
Read-only, on every deploy, before anyone new gets the invite:
- Workers Logs (the dashboard's Observability; their query API refuses the OAuth login): what Cloudflare attaches to the Worker's
  own lines. **No request URL, header or body may be there**: `/authorize`'s query carries the client's `state`, `/token`'s body
  codes and tokens, `/authorize/wait`'s query the sealed sign-in and `/approve/`'s path a request token (Approving in the app); a
  Logpush export, if one is ever set up, likewise.
- After a deploy that adds or changes the app's identities (`APP_ATTEST_APP_ID`, `ANDROID_KEY_APP`): `curl -s
  https://mcp.studium-autopilot.de/.well-known/apple-app-site-association` and `…/.well-known/assetlinks.json` answer the App ID and
  the package with its digests, not 404 (Approving in the app › Universal links and App Links).
- The address's certificate in the zone's Edge Certificates, and that `https://mcp.studium-autopilot.de` is the only address the
  Worker has (step 3 read its workers.dev and preview switches; the dashboard's Domains & Routes shows the rest).
- If the e2e printed `mensa: upstream_unavailable` (an advisory, never a stop: the feed is another site's), ask `mensa` on
  `/open/mcp` again later: it must answer meals or `not_available`.
- The `ready` mail within the hour (Alerts).
- Now and then: the dashboard's CPU p99 per endpoint against Free's 10 ms (CPU), and R2's operations and storage against the free
  tier (Document text › R2's free tier).

The deploy's e2e runs only `pair`, `revoke` and `production`. After a deploy that touches an inbox (decks or plan changes), run
`E2E_STEP=pair`, `deck`, `plan`, then `revoke` against the Worker, with `E2E_BASE=https://mcp.studium-autopilot.de`, the
invite as `E2E_INVITE` and one `E2E_STATE` file (the commands in Running it locally). Never skip `revoke`: it deletes the link,
which no ledger records.

## CPU
Workers Free allows 10 ms of CPU per request; the target is 5 ms at p99 on the PC (`request.bench.ts`, `plan/plan.bench.ts`,
`text/text.bench.ts`; the commands are in their headers). Run the benches on a quiet PC and compare only rows of the same run. What
they showed, and the choices that follow:
- **The store keeps one sealed snapshot, not per-tool slices:** opening it is most of every reading tool's cost, and `overview`, the
  entry tool and the one called most, needs lessons, dates and modules, about 92 % of the bytes, so slicing by tool would leave its
  cost where it is. Reading tools and `update_study_plan` on a 150 KB snapshot, and on the worst plan snapshot, go over 10 ms at p99
  on the PC; if the dashboard shows the p99 near 10 ms at real sizes, the lever is slicing by time (the next two weeks apart from
  the rest), which changes the upload contract.
- **`send_flashcards`** opens no snapshot, and no send opens the waiting deck, so `unchanged`, `replaced` and `deck_waiting` cost what
  `queued` costs. A deck at the text caps sits near 10 ms at p99, its costliest text (one cloze block over 399 `::` lines) over it;
  every such text was refused before "one card per line", so at worst a send overruns where it used to be refused. The lever is
  `readSentDeck`: reading runs of brace-free lines as one block, and a `cleanText` that skips clean lines.
- **`update_study_plan`'s error path** costs about what a write does, since suggestions are made only for the five ids named and
  each row's title key once per call (`chapterLookup.test.ts`); `study_plan` cleans a cut title's final "…" without a full pass.
- **`mensa` on a cache miss** reads the whole feed: the real feed took under 10 ms at p99 on a quiet PC, a feed several times
  larger can go over, and a
  request ended for CPU records neither the plan nor the failure, so the next call asks the site again (one a second per
  isolate); past 256 KB it is `too-large`, which the 5-minute pause covers.
- The text tools: Document text › CPU.

## Residual risks
What the security review left open on purpose, and what bounds it:
- **The Cloudflare account** holds the pepper, the code and, during each request, K and the plaintext; with Time Travel it can
  restore a week of pairing rows (Deletion). Not end to end: 2FA on the account is the defence.
- **Code phishing through a known client.** Someone who adds this connector to their own claude.ai or ChatGPT and gets a student to
  type a code into that page gets a grant; the page truthfully names claude.ai. The app's notice of each new connection, acknowledged
  explicitly, is what catches it: the student sees a connection they didn't make and ends it. A grant that revokes itself after
  reading leaves its tombstone, so the notice still comes; what it read is read. Approving in the app makes the same mistake one
  tap; its own limits are in Approving in the app › What it doesn't stop.
- **The 3,000 link places** can be taken by whoever has the invite or a genuine iPhone with the app per link, 20 an hour per /64 and
  300 a UTC day (Limits). The invite is never in the app, so it leaks only from Philip, the PC or a tester.
- **Rate limits live in each isolate's memory**, so they slow a runaway client, not a distributed attacker; D1's daily writes are
  what an attacker would exhaust, and nothing without a credential writes more than the table above. The limits per link and grant
  are in D1 and hold for requests at once; 15 credentials at their limits would use up a day, and making them takes the invite or
  15 attestations. Registrations take at most a fifth of the day.
- **Text an agent reads**: a defanged address written as words, a percent sign as a named entity, and plain instructions (Prompt
  injection).
- **A deck from a steered or phished grant.** An agent talked into it, or a phished grant, can queue one deck per link, 20 a day;
  nothing else of the student's changes. The app takes it only from a connection the student confirmed, names that connection, and
  offers Rückgängig; Trennen deletes it. What remains is a confirmed agent that sends wrong or unwanted cards.
- **A plan change from a steered or phished grant.** A phished grant changes nothing visible: its changes are served only once the
  student confirmed its connection, and go with "Nein, trennen" or Trennen. A confirmed agent that is steered (injected ILIAS text,
  say) can make 50 calls a day of at most 200 chapter ids: it could untick a module or flip „Alles verstanden nach“ among 60, 70 and
  80 % every day. Nothing else changes (no minutes, lists, to-dos, decks, grades or registrations). The tool says "only when the
  student asks" and is marked destructive, which invites clients to confirm; every applied change is shown on Heute and in the
  Lernplan with its connection's name and Rückgängig for 7 days or until OK; the student's later edit wins; ticks only steer Heute's
  suggestions. The consent says all of this (`consentText.ts`, "Was dein Assistent im Lernplan ändern kann"). What remains: during a
  write the snapshot and chapter keys are plaintext in the Worker's memory; an OTA rollback to a bundle without plan changes leaves
  queued changes unapplied until they expire, though the tool answered `queued`; a student who opens neither Heute nor the Lernplan
  doesn't see the line, though the change applies and stays undoable for 7 days.
- **ChatGPT** is accepted as a public client and tested against a fixture of its real document (OAuth); a sign-in with the real
  ChatGPT is unverified.
