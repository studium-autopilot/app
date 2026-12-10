# Sync relay (`packages/relay/src/server`, `apps/connector/src/relay*.ts`)

Server through which a student's devices (iPhone, iPad, Windows, Android) exchange sync files when iCloud cannot reach all of them (`docs/sync.md`). Every file, name, device label, and join blob is sealed on the device under keys derived from the space secret S, which the server never receives. Runs inside the connector Worker at `https://mcp.studium-autopilot.de/v1/sync/` on its own EU D1 (`RELAY`) and EU R2 (`SYNC`), active only when `SYNC_RELAY=on`.

## What the server holds
- **Space:** random id, counters, `seq`, `list_seq` (listing ETag), active claim, and at most one open join (code-derived lookup + ≤ 512 B sealed blob, claimable 10 min, cleared within ~1 h).
- **Device:** server-drawn slot, `SHA-256(<space>.<slot>.<T>)` (never T), sealed label, last-seen day, daily PUT count.
- **File:** opaque HMAC `pathId`, version, size, fixed-length sealed name (hides file kind), and sealed R2 object `<space>/<pathId>/<version>`.
- **Used challenge:** random id, space id, and 5-min expiry until cleared by a later creation/attested join.
- **Logs:** route name and status only — never space/device IDs, slots, labels, names, or tokens.

## Routes and invariants
- **Transport:** no cookies, no redirects, `Cache-Control: no-store`. Browser `Origin` → 403 before auth. `SYNC_RELAY` off → 404 (crons ignore `RELAY`); on without bindings/pepper → 503. Auth is `Bearer <space>.<slot>.<T>` (missing slot → 401 `removed`).
- **D1-claim before R2-write:** every PUT executes claim (one D1 batch checking all caps and taking a new version) → stream exact declared length into R2 (aborted at 5-min claim deadline) → confirm batch. A refused claim never touches R2. Each version is a distinct R2 key so uploads never overwrite live bodies; failed/cut uploads release under `waitUntil`; replaced versions delete under `waitUntil` (orphans cleaned by sweep). Conflicting claim → 409 `busy` (stale claims > 1 min past deadline may be taken over). Bookings reserve `max(old, new)` bytes until confirmed.
- **Listing & ETags:** `GET /v1/sync/files` returns `list_seq` as ETag (`If-None-Match` → 304 reading 2 rows). `PUT` returns `{version, list_seq}` so devices skip echo reads and keep their ETag when `list_seq` advanced by 1. Labels upload after claiming (`PUT /v1/sync/label`) once the joiner unwraps S.
- **Joins:** one open join per space, 20/day; no gate required (a member vouches via the code). If the joiner holds an attestation (over `joinClientData`, 10 s timeout so Apple outages never block joins), a valid attestation permanently upgrades an `open` space to `attested` (one attestation lifts one space).

## Creating a space
`POST /v1/sync/challenge` issues a 5-min pepper-MACed challenge naming a new space id (stateless). `POST /v1/sync/space` verifies the proof and records the challenge in `relay_used_challenge` inside the creation batch (409 `challenge_used` on replay, even after space deletion). Gates (`server/gate/`):
- **Attested gates** (shared registry with connector, `docs/connector.md` › App Attest / Android key): `app-attest` (`APP_ATTEST_APP_ID`), `android-key` (`ANDROID_KEY_APP` + fresh Google status list ≤ 14 d). Share 50 creations/UTC day.
- **`invite`:** Worker secret `INVITE` (e2e/tests only, never in app builds).
- **`open` (proof of work, `SYNC_OPEN`):** lets non-attested devices (Windows, Mac, Simulator, unattested Android) sync without an iPhone. Outside the attester registry, with its own caps:
  - **Pool:** 20 creations/UTC day, 200 standing (`relay_totals.open_spaces`; past either → 503 `open_full`, scope `new_devices`, alert `relay_open_pool_used`).
  - **Space limits until attested join:** 4 MB and 30 PUTs/Berlin day (`open: true` in listings); deleted after 24 h alone or > 14 Berlin days without a PUT.
  - **Work (`attest/work.ts`):** `parts` nonces (default 8, 1–16) each with `bits` leading zero bits over `SHA-256(seed || i || n)`; `SYNC_OPEN` format `<bits>[x<parts>]` bounded to `2^14` (`11x8`)..`2^19` (`16x8`) expected tries (tuned for slow Hermes phones, ~15–20 s at `15x8`; malformed/out-of-bounds disables gate and mails `sync_open_invalid`). Devices refuse challenges above bounds without trying.
- **Device fallback (`client/create.ts`):** platforms provide ordered `CreationProof` gates (iOS: `app-attest` → `open`; Android: `android-key` → `open`; Windows: `open`). Falls back once on `gate-unsupported`, `gate_off`, or `proof_refused` — never on Apple/network/full errors. UI surfaces distinct causes (only App Attest failures mention Apple).

## Device steps & self-check
- `packages/relay/src/client/` shares HTTP steps across all platforms; `services/relay/keeper.ts` manages secrets (Keychain on mobile, `safeStorage` in Windows main process). S never enters a request; T only enters creation/claim and `Authorization`; join codes only enter HKDF. Secrets persist before sending labels/codes; failed join decryption immediately deletes the claimed slot.
- **Platform self-check (`selfCheck.ts`):** runs once per process before the relay uses a platform's AES-GCM, SHA-256, gzip, and UTF-8 (catches native bugs like Android 9's 16 trailing zero bytes or Java modified UTF-8). Checks randomness (two distinct non-constant 32 B draws) and golden vectors (multi-byte UTF-8, > 64 KiB payload, file/name/label/join seal & open). On mismatch: logs `relay self-check failed: <step>`, marks relay `unavailable` / setup `unsupported`, and sends nothing (leave/delete still work). Any new format needs a golden in `selfCheck.ts`.

## Limits, Budgets and the Brake
- **Per-space / per-device:** 4 MB/file, 400 files, 8 devices, 8 MB/space (1 MB while alone; 4 MB / 30 PUTs/day for `open`), 40 PUTs/device & 100 PUTs/space per Berlin day, 400 req & 20,000 D1 rows read per device/UTC day.
- **Account free-tier protection (30% share of Cloudflare Free, R2 fits beside connector's 9 GB / 558k A / 9.3M B):**

| UTC day budget | Relay | Free limit |
|---|---|---|
| Worker requests | 30,000 (≤ 5,000 unauthenticated) | 100,000 |
| D1 rows written | 30,000 (incl. janitor, sweep, counters) | 100,000 |
| D1 rows read | 1,500,000 | 5,000,000 |
| R2 Class A / Class B | 8,000 (248k/31d) / 15,000 (465k/31d) | 1M / 10M per month |
| R2 stored / Spaces created | 0.9 GB / 50 | 10 GB / — |

- **Two counting layers:** Layer 1 tracks counts per isolate and flushes to `relay_day` every 200 requests or 5 min (exact SQL caps for bytes, PUTs, creations; retries failed flushes so the relay brakes early rather than late). Layer 2 (`CF_ANALYTICS_TOKEN` + `CF_ACCOUNT_ID`) queries Cloudflare GraphQL Analytics hourly for account-wide usage (also drives `free_half` for the connector).
- **Cumulative brake (`relay_brake`, never affects connector routes):**
  1. *No new devices* (503 `relay_full`, scope `new_devices`): at 80% relay budget, 50 creations, or 70% shared limit (also when unauthenticated requests hit 5,000).
  2. *No writes* (503 `relay_paused`, scope `writes`; reads/lists continue): at daily PUTs/rows-written or 85% shared limit.
  3. *Off* (503 `relay_paused`, all `/v1/sync/*`, cached in isolate memory): at relay req/rows-read/R2-reads or 95% shared limit.
- **Alerts:** share the connector alert channel (`docs/connector.md` › Alerts; ≤ 1 mail/kind/UTC day): `free_half`, `relay_budget_half`, `relay_creations_day`, `relay_new_paused`, `relay_writes_paused`, `relay_off`, `relay_open_pool_used`, `sync_open_invalid`, `analytics_unset`, `analytics_failed`, `relay_unanswered` (30 s cap in cron so a hung relay never delays connector alerts). `node apps/connector/scripts/health.mjs --relay` checks the same rules.
- **Row cost:** a PUT writes 7 D1 rows across claim + confirm (supports ~320 exam-peak students within 30,000 rows/day). No route counts file rows; counters live on summary rows.
- **What budgets can't stop:** unauthenticated floods against Cloudflare's 100k account cap, or genuine attested phones exhausting the relay's own budget (which pauses only the relay, never the connector).

## Retention, Deletion and Cron Query Budget
- **Janitor:** runs in hourly & daily crons (≤ 21 statements, ≤ 1,000 rows written, bounded by remaining daily write budget; skipped when `SYNC_RELAY` off or at brake step 3, except expired joins still clear at step 3). Clears expired joins (> 10 min, ≤ 100/run), abandoned claims (> 10 min), unseen devices (> 90 d; last device deletes space), lone spaces (> 7 d; `open` > 24 h alone or > 14 d without PUT), and day rows > 40 d. Privacy policy promises deletion "in der Regel" within 2 days.
- **R2 sweep:** runs at most every 7 days (3 list calls/run, cursor in D1), deleting orphan objects > 1 h old whose version no D1 row references.
- **Space deletion:** deletes D1 rows first in a guarded batch (so concurrent joins/uploads aren't silently wiped), then deletes listed R2 objects. D1 Time Travel retains backups up to 7 days on Workers Free (update privacy policy before moving to Paid's 30 days).
- **Cron D1 query cap (Workers Free = 50 queries/invocation):** shared across connector janitor (13 daily / 4 hourly), health check (2), alert gate (2), relay day/brake (2), relay janitor (≤ 21), sweep (≤ 5), old day rows (1 daily), flush (1), relay findings (2–3) = **≤ 49 daily / ≤ 40 hourly**. Google's status-list cron runs in its own trigger (1 read, ≤ 1 write).

## Going live
**Needs Philip's OK.** `wrangler.toml`'s top level binds `RELAY`/`SYNC` only after both exist (prevents wrangler auto-provisioning outside EU), and sets `SYNC_RELAY = "on"` last:
1. `wrangler d1 create studium-autopilot-relay --jurisdiction eu`
2. `wrangler r2 bucket create studium-autopilot-sync --jurisdiction eu --storage-class Standard`
3. Add `[[d1_databases]]` (`binding = "RELAY"`, `migrations_dir = "migrations/relay"`) and `[[r2_buckets]]` (`binding = "SYNC"`, `jurisdiction = "eu"`) to `apps/connector/wrangler.toml` top level and commit.
4. `wrangler d1 migrations apply RELAY --remote --env=""` (additive-only migrations).
5. Set Worker secrets `CF_ANALYTICS_TOKEN` (read-only Account Analytics: Read) and `CF_ACCOUNT_ID`; verify first hourly check numbers against Cloudflare dashboard.
6. Commit `SYNC_RELAY = "on"` under `[vars]` and deploy via `deploy-phase3.sh`.
7. With Philip's OK after step 6, enable `open` gates: `wrangler secret put SYNC_OPEN --env=""` (`15x8`) and `LINK_OPEN` as needed (`wrangler secret delete` switches off).

**Disabling / tearing down:** removing `SYNC_RELAY = "on"` and deploying makes `/v1/sync/*` return 404 while keeping data (do not leave off for more than a few hours, as janitor deletions pause). Full teardown: remove switch and both bindings, deploy, then delete R2 objects/bucket and D1 database.
