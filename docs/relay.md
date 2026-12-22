# Sync relay (`packages/relay/src/server`, `apps/connector/src/relay*.ts`)

Server through which a student's devices (iPhone, iPad, Windows, Android) exchange sync files when iCloud cannot reach all of them (`docs/sync.md`). Every file, name, device label and join blob is sealed on the device under keys derived from the space secret S, which the server never receives. Runs inside the connector Worker at `https://mcp.studium-autopilot.de/v1/sync/`.

## Routes and invariants
- **Joins:** no gate required: a member vouches for the joiner through the code. The joiner's attestation waits at most 10 s, so Apple outages never block a join; a valid one permanently upgrades an `open` space to `attested` (one attestation lifts one space).

## Creating a space
- **`invite`:** Worker secret `INVITE`, for e2e and tests only, never in app builds.
- **`open` (proof of work, `SYNC_OPEN`):** lets devices without an attestation (Windows, Mac, Simulator, unattested Android) sync without an iPhone. Its work bounds are tuned for slow Hermes phones (~15–20 s at `15x8`).
- **Device fallback (`client/create.ts`):** falls back once to the next gate when one is unsupported, off or refused its proof, never on Apple, network or full errors. The UI names distinct causes; only App Attest failures mention Apple.

## Device steps & self-check
- S never enters a request; T enters only the creation or claim and `Authorization`; join codes only HKDF. Secrets persist before labels or codes are sent; a failed join decryption deletes the claimed slot at once.
- **Platform self-check (`selfCheck.ts`):** catches native bugs such as Android 9's 16 trailing zero bytes or Java's modified UTF-8 before the relay uses a platform's crypto. Any new format needs a golden in `selfCheck.ts`.

## Limits, Budgets and the Brake
- **Budgets:** the relay takes 30 % of each shared Cloudflare Free limit, R2 by hard caps beside the connector's worst case. Counts flush per isolate, and failed flushes are retried, so the relay brakes early rather than late. Account-wide usage needs `CF_ANALYTICS_TOKEN` and `CF_ACCOUNT_ID`. `node apps/connector/scripts/health.mjs --relay` checks the same rules.
- **Row cost:** a PUT writes 7 D1 rows across claim and confirm (~320 exam-peak students within 30,000 rows a day). No route counts file rows; counters live on summary rows.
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
6. Commit `SYNC_RELAY = "on"` under `[vars]` and deploy via `deploy-phase3.sh`.
7. With Philip's OK after step 6, enable `open` gates: `wrangler secret put SYNC_OPEN --env=""` (`15x8`) and `LINK_OPEN` as needed (`wrangler secret delete` switches off).

**Disabling / tearing down:** removing `SYNC_RELAY = "on"` and deploying makes `/v1/sync/*` return 404 while keeping data (don't leave it off for more than a few hours: janitor deletions pause). Full teardown: remove the switch and both bindings, deploy, then delete the R2 objects and bucket and the D1 database.
