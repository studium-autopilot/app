# Sync relay runbook (`apps/connector/src/relay*.ts`)

What Philip needs to run the relay inside the connector Worker (`https://mcp.studium-autopilot.de/v1/sync/`). The alert mails
link here. The design is in the code and its tests.

## Creating a space
- **`invite`:** Worker secret `INVITE`, for e2e and tests only, never in app builds.
- **`open` (proof of work, `SYNC_OPEN`):** lets devices without an attestation (Windows, Mac, Simulator, unattested Android) sync without an iPhone. Its work bounds are tuned for slow Hermes phones (~15–20 s at `15x8`).
- **Device fallback (`client/create.ts`):** falls back once to the next gate when one is unsupported, off or refused its proof, never on Apple, network or full errors. The UI names distinct causes; only App Attest failures mention Apple.

## The live line (`packages/relay/src/live.ts`)
- It says that another device changed the files, how many others are open, and why it ends a line, never a file, a name, a device id or a key. What it says is only a reason to sync, so a lost message costs time, never data.
- **Uploads hurry only while another device is open** (`apps/mobile/src/state/syncTiming.ts`), since each counts against the relay's day. Alone, a device keeps the thrifty waits and hands over what waits when another opens or its own app closes.
- **It may fail without harm** (blocked WebSockets, the binding missing, the account's Durable Object limit used up): devices then look for changes every minute at first, then every ten. To check it: with two devices open, a to-do added on one shows on the other within about 5 s; after a minute instead, the line is down. Then look for `live_failed` in the Worker's logs (`wrangler tail`) and at the account's Durable Object requests in Cloudflare's dashboard. Nothing needs repairing on the devices: they open the line again by themselves.
- React Native sends an `Origin` on every WebSocket, so this one route takes requests with one; the device token still decides.

## Limits, Budgets and the Brake
- **Budgets:** the relay takes 30 % of each shared Cloudflare Free limit, R2 by hard caps beside the connector's worst case. Counts flush per isolate, and failed flushes are retried, so the relay brakes early rather than late. Account-wide usage needs `CF_ANALYTICS_TOKEN` and `CF_ACCOUNT_ID`. `node apps/connector/scripts/health.mjs --relay` checks the same rules.
- **Row cost:** a PUT writes 7 D1 rows across claim and confirm (~320 exam-peak students within 30,000 rows a day while their devices are used one at a time; an hour of learning with a second device open, with a change every 20 s, is about 45 PUTs, 315 rows). No route counts file rows; counters live on summary rows.
- **What budgets can't stop:** unauthenticated floods against Cloudflare's 100k account cap, or genuine attested phones exhausting the relay's own budget (which pauses only the relay, never the connector).

## Retention, Deletion and Cron Query Budget
- **Janitor:** the privacy policy promises deletion "in der Regel" within 2 days.
- **Space deletion:** D1 rows go first in a guarded batch (so concurrent joins and uploads aren't silently wiped), then the listed R2 objects. D1 Time Travel keeps backups up to 7 days on Workers Free: update the privacy policy before moving to Paid's 30 days.
- **Cron D1 query cap (Workers Free = 50 queries/invocation):** shared across connector janitor (13 daily / 4 hourly), health check (2), alert gate (2), relay day/brake (2), relay janitor (≤ 21), sweep (≤ 5), old day rows (1 daily), flush (1), relay findings (2–3) = **≤ 49 daily / ≤ 40 hourly**. Google's status-list cron runs in its own trigger (1 read, ≤ 1 write).

## Going live
**Needs Philip's OK.** `wrangler.toml`'s top level binds `RELAY`/`SYNC` only after both exist (prevents wrangler auto-provisioning outside EU), and sets `SYNC_RELAY = "on"` last:
1. `wrangler d1 create studium-autopilot-relay --jurisdiction eu`
2. `wrangler r2 bucket create studium-autopilot-sync --jurisdiction eu --storage-class Standard`
3. Add `[[d1_databases]]` (`binding = "RELAY"`, `migrations_dir = "migrations/relay"`) and `[[r2_buckets]]` (`binding = "SYNC"`, `jurisdiction = "eu"`) to `apps/connector/wrangler.toml` top level and commit.
4. `wrangler d1 migrations apply RELAY --remote --env=""` (additive-only migrations).
5. Set Worker secrets `CF_ANALYTICS_TOKEN` (read-only Account Analytics: Read) and `CF_ACCOUNT_ID`; verify the first hourly check's numbers against the Cloudflare dashboard.
6. Add the live line's Durable Object to the top level, as `env.dev` has it but without `LIVE_IN` (then the objects live in the EU): `[[durable_objects.bindings]]` (`name = "LIVE"`, `class_name = "SyncSpace"`) and its `[[migrations]]` (`new_sqlite_classes = ["SyncSpace"]`). A Durable Object migration can't be rolled back with the Worker's version, so it goes in its own deploy, before the switch.
7. Commit `SYNC_RELAY = "on"` under `[vars]` and deploy via `deploy-phase3.sh`.
   - **Before an app that uses the relay ships**, the published privacy policy has to describe the sync for every platform it reaches (it says per platform what the app connects to), with the live line: while an app is open, the server knows which of a space's devices are connected.
8. With Philip's OK after step 7, enable `open` gates: `wrangler secret put SYNC_OPEN --env=""` (`15x8`) and `LINK_OPEN` as needed (`wrangler secret delete` switches off).

**Disabling / tearing down:** removing `SYNC_RELAY = "on"` and deploying makes `/v1/sync/*` return 404 while keeping data (don't leave it off for more than a few hours: janitor deletions pause). Full teardown: remove the switch and both bindings, deploy, then delete the R2 objects and bucket and the D1 database.
