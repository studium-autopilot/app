# Sync relay runbook (`apps/connector/src/relay*.ts`)

What Philip needs to run the relay inside the connector Worker (`https://mcp.studium-autopilot.de/v1/sync/`). The alert mails
link here. The design is in the code and its tests.

## Creating a space
- **`invite`:** Worker secret `INVITE`, for e2e and tests only, never in app builds.
- **`open` (proof of work, `SYNC_OPEN`):** lets devices without an attestation (Windows, Mac, Simulator, unattested Android) sync without an iPhone. Its work bounds are tuned for slow Hermes phones (~15–20 s at `15x8`), so they hold no script back: what does is the pool (`OPEN`) and a share of the day of its own (`OPEN_SHARE`). A script can use that share up, and then devices without an attestation wait until 00:00 UTC while every space with an attested one goes on. On the mail `relay_open_share_used` or `relay_open_pool_used`: raise the bits, or delete `SYNC_OPEN` to take no new such spaces.
- **Device fallback (`client/create.ts`):** falls back once to the next gate when one is unsupported, off or refused its proof, never on Apple, network or full errors. The UI names distinct causes; only App Attest failures mention Apple.

## When changes arrive late: checking the live line
Without the line nothing is lost and nothing needs repairing on the devices: they look for changes themselves and open it again.
1. Check it only after an hour in which neither device changed anything, on a day with few changes: after many, uploads wait a minute or longer on purpose, with the line standing. Open the app on two devices and add a to-do on one. On the other within about 5 s: the line stands. After a minute or more: it is down.
2. Down on one network only: that network blocks WebSockets. Nothing to do.
3. Down everywhere: check that the deployed Worker has the `LIVE` binding (› Going live, step 6), look for `live_failed` in its logs (`wrangler tail --format json --env=""` in `apps/connector`), and in Cloudflare's dashboard whether the account's Durable Objects used up the free day. That limit resets at 00:00 UTC.

## Limits, Budgets and the Brake
- **Budgets:** the relay takes 30 % of each shared Cloudflare Free limit, R2 by hard caps beside the connector's worst case. Counts flush per isolate, and failed flushes are retried, so the relay brakes early rather than late. Account-wide usage needs `CF_ANALYTICS_TOKEN` and `CF_ACCOUNT_ID`. `node apps/connector/scripts/health.mjs --relay` checks the same rules.
- **Row cost:** a PUT writes 7 D1 rows across claim and confirm (~320 exam-peak students within 30,000 rows a day while their devices are used one at a time; an hour of learning with a second device open, with a change every 20 s, is about 45 PUTs, 315 rows). No route counts file rows; counters live on summary rows.
- **What budgets can't stop:** the live line's free 100,000 Durable Object requests a day being used up by one device's pings (Cloudflare answers them without waking the hub and doesn't say whether they count; without the line devices look for changes themselves), unauthenticated floods against Cloudflare's 100k account cap, or genuine attested phones exhausting the relay's own budget (which pauses only the relay, never the connector).

## Retention, Deletion and Cron Query Budget
- **Janitor:** the privacy policy promises deletion "in der Regel" within 2 days.
- **Space deletion:** a space of class `open` loses its devices at once and its files with the janitor's next runs (hourly), so nobody can have many full spaces written off in one burst. For an attested one D1 rows go first in a guarded batch (so concurrent joins and uploads aren't silently wiped), then the listed R2 objects. D1 Time Travel keeps backups up to 7 days on Workers Free: update the privacy policy before moving to Paid's 30 days.
- **Cron D1 queries (Workers Free = 1,000 a run; a batch counts as one):** counted stricter, each statement of a batch as one: connector janitor (13 daily / 10 hourly, its file requests' sweep included), health check (2, and 1 while `ANDROID_KEY_APP` is set), alert gate (2), relay day/brake (2), relay janitor (≤ 40), sweep (≤ 5), old day rows (1 daily), flush (1), relay findings (2–3) = **≤ 70 daily / ≤ 66 hourly**. Google's status-list cron runs in its own trigger (1 read, ≤ 1 write).
- **The janitor's pace:** a run deletes at most seven spaces left alone, the day's 25 runs 175; a day can create 150 (50 attested, 100 `open`). It is less when abandoned claims or unseen devices use the same budget, or spaces hold many files: a run writes at most 550 rows, about one a file, so the largest space (400 files) goes in a run almost alone. Raise a day's creations only together with this (`apps/connector/src/relayCleanup.test.ts`).

## Going live
**Needs Philip's OK.** `wrangler.toml`'s top level binds `RELAY`/`SYNC` only after both exist (prevents wrangler auto-provisioning outside EU), and sets `SYNC_RELAY = "on"` last:
1. `wrangler d1 create studium-autopilot-relay --jurisdiction eu`
2. `wrangler r2 bucket create studium-autopilot-sync --jurisdiction eu --storage-class Standard`
3. Add `[[d1_databases]]` (`binding = "RELAY"`, `migrations_dir = "migrations/relay"`) and `[[r2_buckets]]` (`binding = "SYNC"`, `jurisdiction = "eu"`) to `apps/connector/wrangler.toml` top level and commit.
4. `wrangler d1 migrations apply RELAY --remote --env=""` (additive-only migrations), again before each deploy that brings a new one: `deploy-phase3.sh` applies only the connector's.
5. Set Worker secrets `CF_ANALYTICS_TOKEN` (read-only Account Analytics: Read) and `CF_ACCOUNT_ID`; the hourly check says nothing while every shared limit is below half, and reports a read that failed (`analytics_failed`) only once the relay is on, so look for that mail in the first hour after step 7.
6. Add the live line's Durable Object to the top level, as `env.dev` has it but without `LIVE_IN` (then the objects live in the EU): `[[durable_objects.bindings]]` (`name = "LIVE"`, `class_name = "SyncSpace"`) and its `[[migrations]]` (`new_sqlite_classes = ["SyncSpace"]`). A Durable Object migration can't be rolled back with the Worker's version, so it goes in its own deploy, before the switch. If that deploy stops after it uploaded the Worker, fix forward: `deploy-phase3.sh` names a `wrangler rollback` to the version before, which Cloudflare refuses across the migration.
7. Commit `SYNC_RELAY = "on"` under `[vars]` and deploy via `deploy-phase3.sh`.
   - **Before an app that uses the relay ships**, the published privacy policy has to describe the sync for every platform it reaches (it says per platform what the app connects to), with the live line: while an app is open, the server knows which of a space's devices are connected.
8. With Philip's OK after step 7, enable `open` gates: `wrangler secret put SYNC_OPEN --env=""` (`15x8`) and `LINK_OPEN` as needed (`wrangler secret delete` switches off).

**Disabling / tearing down:** removing `SYNC_RELAY = "on"` and deploying makes `/v1/sync/*` return 404 while keeping data (don't leave it off for more than a few hours: the janitor's deletions pause, and clearing the wrapped keys of expired codes with them). Full teardown: remove the switch, the three bindings (`RELAY`, `SYNC`, `LIVE`) and the export of `SyncSpace` in `src/worker.ts`, keep the `[[migrations]]` entry and add one after it (a new `tag`, `deleted_classes = ["SyncSpace"]`), deploy, then delete the R2 objects and bucket and the D1 database.
