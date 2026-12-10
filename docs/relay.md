# Sync relay (`packages/relay/src/server`, `apps/connector/src/relay*.ts`)

The server through which a student's devices of any kind (iPhone, iPad, the Windows app, later Android) exchange their sync files
when iCloud doesn't reach all of them (docs/sync.md). Every file is sealed on the device under keys derived from the space's
secret S, which the server never gets (`packages/relay`'s root: keys, envelope, names, labels, join). It runs in the connector's
Worker at `https://mcp.studium-autopilot.de/v1/sync/`, with a D1 database (`RELAY`) and an R2 bucket (`SYNC`) of its own, both in
the EU jurisdiction, and answers only while the switch `SYNC_RELAY` is `on`. The app's side, which seals, lists and obeys the
refusals below: docs/sync.md › Backend › The relay.

## What the server holds
Only what it needs to route, count and delete; everything a device wrote is sealed under keys it can't derive:
- a space: a random id, its counters, `seq` (the last version given) and `list_seq` (what a listing's ETag is), the claim in
  progress, and its one open join (a lookup derived from the code, which never reaches the server, and a sealed blob of at most
  512 bytes, claimable for 10 minutes; a claim, a new code or the space's deletion removes it, and the janitor clears it within
  about an hour after its 10 minutes);
- a device: a slot the server drew, the SHA-256 of `<space>.<slot>.<T>` (never T), a sealed label, the day it was last seen and its
  PUTs that day;
- a file: its pathId (an HMAC that says nothing about the file), version, size and sealed name (one length for every file, so it
  doesn't show the file kind), and the sealed bytes in R2 at `<space>/<pathId>/<version>`;
- a used challenge: its random id, the space it made or lifted and its expiry, until a later creation or attested join clears it.

The log gets the route's name and the status, never an id, slot, label, name or token. `relayDump.test.ts` seals real files,
labels and a join with the package's functions, runs every route and searches the database, the bucket and the log for each secret,
plaintext and device id in four encodings.

## Routes
- **Never a cookie, never a redirect;** every answer is JSON or a body with `Cache-Control: no-store`. The relay's paths reach only
  the relay and the connector's paths only the connector. With the switch off, `/v1/sync/*` answers exactly as any unknown path
  does (404) and the crons leave the relay's database alone; on but without its D1, bucket or the pepper, it answers 503. A
  request with an `Origin` header (a browser's) is 403 before anything is read, as on the connector's `/v1/*`.
- **A device's credential** is `Bearer <space>.<slot>.<T>`. A slot without a row is 401 `removed` (removed by another device, or
  the space deleted); the server keeps no record of a deleted space, so the device tells an expired space from a removal by itself.
- **R2 is written only after D1 claimed it.** A PUT runs claim → R2 → confirm: one D1 batch checks every cap and takes a new
  version, the body streams into R2 at exactly the length it declared and is aborted at the claim's deadline (5 minutes), and a
  second batch confirms. A refused claim never touches R2. A failed or cut upload is released under `waitUntil`, so a client that
  leaves can't stop it. Each version is an object of its own (`<space>/<pathId>/<version>`), so an upload never writes over the
  body a listing still names: an unconfirmed body is never served, and a lost confirm can't leave D1 naming a body R2 no longer
  holds. A confirm deletes the version it replaced under `waitUntil`; a release deletes its claim's object only when its batch
  took the claim (one that found the claim confirmed meanwhile leaves the file's body alone); a confirm that found nothing deletes
  its object unless a row holds that version. Two claims on one pathId: the second gets 409 `busy`; a claim whose deadline passed
  over a minute ago is taken over, and the old one's late confirm finds nothing. An object none of these deleted (a taken-over
  claim's, a replaced version whose delete didn't run) is the sweep's.
- **Bookings.** Until its confirm, a file is booked at the larger of its old and new size, so the space's and the relay's byte caps
  hold whichever body R2 ends up with; a release keeps the larger booking for an existing file for the same reason.
- **A PUT answers `{version, list_seq}`** so the device marks its own file read at that version and takes the new ETag only when it
  is one above the one it held (another device's change in between leaves its next list a full one).
- **Listing.** `GET /v1/sync/files` sends `list_seq` as its ETag; with `If-None-Match` it answers 304 after reading 2 rows. A
  change to the files, the devices or their labels raises `list_seq`: a confirm, a release, a join, a label, a removal. A device's
  last-seen day doesn't, so a 304 can leave a listing with an older `seen` than the server holds. A new file shows only once
  confirmed; a file being replaced shows its old version until then.
- **The label comes after the claim** (`PUT /v1/sync/label`), not with it. A joining device learns S only from the join's blob,
  which the claim hands over, so it can't seal its label before; and the server draws every slot, so slots stay in the id alphabet
  and the creator and the joiner send their label the same way. The label raises `list_seq`, so a code screen listing with
  `If-None-Match` sees it arrive.
- **Joins meet no gate:** a member vouches for the new device by showing it the code. One open join per space, 20 a day. A
  joining device that has an attestation sends it with its claim (over `joinClientData`, whose label differs from creation's, so
  neither proof serves the other step); an attested gate's yes makes an `open` space `attested` for good (› Creating a space), and
  its challenge is then used: one attestation lifts one space. A missing or refused one leaves the space as it was and the join
  goes in all the same. The device waits for its attestation 10 s at most (`client/pairing.ts`), then claims without it: App
  Attest asks Apple's server, which may not answer while ours does, and a join never waits on Apple.

## Creating a space
`POST /v1/sync/challenge` gives a challenge that names a new space id and expires in 5 minutes; nothing is stored. The device
proves itself over it, and `POST /v1/sync/space` creates the space with that id and marks the challenge used until it expires
(`relay_used_challenge`, in the creation's batch), so one proof makes at most one space, also after that space was deleted (a
second use is 409 `challenge_used`). Without the mark, one solved proof would make and delete spaces until it had the day's pool.
Each creation and attested join clears the marks that ran out, so no cron touches them. Each proof kind is a gate with its own
switch (`server/gate/`):
- each attestation kind the connector's registry switches on (docs/connector.md › App Attest › Kinds), the same the link gate
  takes: an `attestedGate`, whose client data holds the challenge and the hash of T. `app-attest` (iPhone, iPad) is on while
  `APP_ATTEST_APP_ID` is set; `android-key` (Android) while `ANDROID_KEY_APP` is set and Google's status list was checked within
  14 days (docs/connector.md › Android key). Both gates read one live list per isolate, so a kind turns off and on again at both
  together.
- `open`: a proof of work, for every device without an attestation (below); on while `SYNC_OPEN` names its work.
- `invite`: the Worker's invite secret, for the e2e and tests, never in a build; on while `INVITE` is set.

A kind whose gate is off is 403 `gate_off`; a refused proof is 403 `proof_refused`, and the log says why. Spaces are `attested`
(an attestation kind's), `open` or `invited`: the attestation kinds share the day's 50 creations, `open` has a pool of its own.

### `open` (`server/gate/openGate.ts`, `attest/work.ts` in `packages/connector`)
So two PCs, two Androids or a Mac can sync with no iPhone (R8; decisions A039, A042). A proof of work proves no install, only that
time was spent, so it never enters the attestation registry, whose spaces are `attested`, and keeps limits of its own:
- **The pool:** 20 `open` spaces a UTC day and 200 standing, each counted in the batch that creates (`relay_day.open_creations`,
  `relay_totals.open_spaces`, kept by the creation, the upgrade and the deletion), so no check counts rows. Past either, 503
  `open_full` (scope `new_devices`) until 00:00 UTC and the alert `relay_open_pool_used`; attested creations and joins are
  untouched. The worst case, 200 spaces at 4 MB and 30 PUTs, fits the relay's bytes and Class A budgets (`relayBudgets.test.ts`).
- **Until an attested device joins:** 4 MB and 30 PUTs a Berlin day (a lone space's 1 MB as for every class); the listing says
  `open: true`. A device joining with an attestation lifts that for good.
- **Short-lived:** an `open` space alone for 24 hours (`lone_at`, from its creation or its second device's leaving) or whose last
  PUT, or creation, was more than 14 Berlin days ago is deleted by the janitor; a member's later request is 401 `removed`. The
  listing's `open: true` is how a device knows its space ends after 24 hours alone, not 7 days (docs/sync.md › The relay's switch).
- **The work:** over the gate's client data, seed = SHA-256(`studium-autopilot open work v1\n` ‖ client data); part i of
  `parts` is solved by a nonce n when SHA-256(seed ‖ i ‖ n), i one byte and n four bytes big-endian, starts with `bits` zero
  bits. The server checks it with nine short SHA-256. Several parts rather than one harder one, so the time varies less: the
  slowest phone's wait matters more than the mean. The switch is `<bits>` or `<bits>x<parts>` (parts 1 to 16, 8 when not
  named), a Worker secret as `APP_ATTEST_APP_ID` is; the challenge's answer names it (`work: {bits, parts}`), so
  `wrangler secret put SYNC_OPEN --env=""` retunes it without a build or a deploy. Malformed, the gate is off and each isolate's
  first request mails `sync_open_invalid`. `wrangler.toml` never sets it (`relaySwitch.test.ts`).
- **Its bounds** (`WORK_TRIES`): the expected tries, parts × 2^bits, from 2^14 (`11x8`) to 2^19 (`16x8`); a switch outside them
  counts as malformed, off with its alert, and a device refuses a challenge asking more (`gate-failed`) before it tries. Past
  2^19 a phone would do all the work and meet `challenge_expired`: an old phone (about 13,000 tries a second: `15x8` in 15 to
  20 s) needs 40 s on average for 2^19, and even one part's 99th percentile, 4.6 times its mean, stays within the challenge's 5
  minutes. Under 2^14 the work is free, 20 ms of Node, so the value is a slip (`5` for `15`), not a tuning.
- **Why it is tuned for the slowest phone, not a laptop's 20 seconds:** Android does the work in Hermes's interpreter, a PC in
  V8's JIT, about 14 times faster at it (60,000 tries a second against 784,000 to 860,000 on one server core), and anyone with
  native code or a GPU solves any work a phone can in a moment. So the work only makes a script's spaces cost something; the pool,
  its alert and the switch are what hold. Rejected: a mail from the student's uni address (`uni-mail`, relay design §3b), kept for
  when the pool is abused; a work sized for laptops, which would keep an old phone at it for many minutes.

On the device, the proof is its platform's `CreationProof` (`client/create.ts`), passed to the keeper: whether this device can start
a space now and, if so, the gates it proves itself through in order; if not, why, as a reason the app words. The keeper and the
client steps know no kind, so a new kind is its gate, its provider and their wiring, never a change to the steps
(`keeper.creation.test.ts` starts a space through a kind only the test knows). The iPhone and iPad bring App Attest and then
`open` (`native/appAttestProof.ts`; where App Attest isn't supported, the Simulator and a Mac, `open` alone), an Android its hardware key attestation and then `open` (`native/androidKeyProof.ts`; a binary without the
module `open` alone), the Windows app `open`
(`native/desktopCreation.ts`, the work done in the main process between its other tasks, asked through its `relay:create`
channel). A gate this device can't give (`gate-unsupported`), one the server has off (`gate_off`) or whose proof it refused
(`proof_refused`) moves the step to the next gate once, with one more challenge; never twice, never back, and not for any other
failure (Apple not answering, the relay full, offline), which the app words as it is. The work runs in slices with a pause
between them, so the screen stays responsive while it runs.

**The student learns the real cause** (`services/relay/failure.ts`, the words in `screens/settings/relayText.ts`). The package's
reading of an answer is about obeying it, so one of its reasons can hold several causes; the app tells them apart by the `error`
the server names: the gate off (`gate_off`), the proof refused (`proof_refused`), the challenge run out or used
(`challenge_expired`, `challenge_used`), and the open pool (`open_full`) apart from the relay's own limit for new devices
(`relay_full`). A proof this device couldn't give is named by the gate it tried: App Attest's, the work's, another
attestation's. Only App Attest's failure names Apple, so a device that doesn't use App Attest is never told about Apple; no two
causes share a sentence (`keeper.refusals.test.ts`, on the fake's own answers). An error a later server adds reads as the
reason it has today, so an older app words it as before.

## A device's steps (`packages/relay/src/client/`)
Starting a space, giving and taking a code, the device list, removing a device and deleting the space are plain steps over HTTP
the device brings, the same on every device kind. They return what the server answered as data; keeping the secret, obeying a
pause and the words are the caller's. The app's caller is one for every device kind, `services/relay/keeper.ts`, over the secret
store and HTTP it is given: the Keychain and `native/relayHttp.ts` on the iPhone, the vault (`safeStorage`) and the same HTTP over
Node's fetch in the Windows main process, so S and T never leave the side that holds them.
- **One reading of the server's answers** (`client/answers.ts`, `refusalOf`): the sync and the setup steps on every device kind
  read a refusal alike and obey it for the same scope until its `retry-after` (› Budgets and the brake); a setup step names it
  with `failureOf`.
- S is drawn on the device that starts the space and goes into no request; T only into the request that makes its slot, the
  space's creation or a join's claim (the server keeps its hash), and the `Authorization` header; the code only into HKDF (its lookup and the wrap key), never into a request.
- A device keeps the secret a step returns before it sends anything else with it (its label, a code), so no slot is left on the
  server that the device can't remove.
- A join whose blob doesn't open with the code typed, or names another space, is taken back: the new slot is deleted at once and
  nothing is kept, so a server can't hand a device another space or another key.
- Text that isn't a code (`readJoinCode`) sends nothing. A code that ran out, was used, was replaced by "Neuer Code" or belongs to a
  space deleted meanwhile is the same 404 `no_join`: the server keeps no record to tell them apart.

## The self-check (`selfCheck.ts`)
Every device kind brings its own AES-GCM, SHA-256, gzip and UTF-8 (`RelayPlatform`: expo-crypto and fflate on the iPhone, iPad and
Android, WebCrypto in the Windows main process and the Worker), and the golden tests run only the JavaScript halves. A binding that
opens its own bytes but seals or opens them unlike the others passes every probe a device makes of itself, and writes files no
other device reads and reads none of theirs, without a sign: Android 9's expo-crypto before 58.0.9 returned 16 zero bytes behind
every plaintext. So each device runs the goldens on itself before the relay uses its platform (`checkPlatform`): the golden S's
keys, then a file, a name, a label and a join, each sealed with its golden IV and compared byte for byte with what WebCrypto makes,
each golden opened and compared with its plaintext, and a file through the platform's own gzip and a random IV opened again.
- **What the goldens reach:** the file's text holds characters of 2, 3 and 4 bytes in UTF-8, and a second file runs to 17 blocks
  of 4 KiB, past 64 KiB: a binding that copies in slices can go wrong only past its first block, and Java's "modified UTF-8" only
  outside the BMP (an emoji in a to-do). Both files' sealed bytes are compared by SHA-256, their gzip made of stored blocks so
  they depend on the platform's UTF-8 but not its gzip.
- **Randomness first:** two 32-byte draws must differ and neither be one byte repeated. A constant `randomBytes` seals files every
  device opens, but gives every space the same S and every file under it the same IV, which GCM can't survive.
- **Once per process,** when the relay's deps are made (`services/relay/deps.ts`, which the Windows main process uses too), so the
  verdict is in before the student can tap anything; a sync or a step never runs it again.
- **On a mismatch** the relay is `unavailable` and every step that seals or opens (setting up, a code, a join, the device list)
  answers `unsupported`: nothing is sent, so no file goes out and no mark moves. Leaving and deleting, which neither seal nor
  open, still go. A throw is a mismatch at its step; the next launch checks again.
- **The log** gets one line, `relay self-check ok` or `relay self-check failed: <step>` (random, keys, file, name, label or
  join), never bytes.
- A new format gets its golden there too, beside its golden test.

## Limits
4 MB a file, 400 files, 8 devices and 8 MB a space; 1 MB while a space has one device; 40 PUTs a device and 100 a space each Berlin
day; 0.9 GB for the whole relay, which beside the connector's own worst case (9 GB) stays within R2's free 10 GB. The day's caps
(PUTs, joins) answer 429 with `retry-after` until midnight in Berlin; the relay's storage cap answers 503 with the scope `writes`.
Each device also has 400 requests and 20,000 D1 rows read a UTC day (429 `device_requests` or `device_rows_read` until 00:00 UTC).
A space of class `open` keeps to 4 MB and 30 PUTs a Berlin day until an attested device joins; its refusals say `open: true`.

## Budgets and the brake
(`server/budgets.ts`, `ledger.ts`, `admission.ts`, `deviceUse.ts`; `apps/connector/src/relayHealth.ts`, `analytics.ts`.) The relay
must never cost money or take the connector's share of Cloudflare's free plan, whose limits are the account's: past its day's
requests or D1 rows everything is refused until 00:00 UTC, the connector included. So the relay keeps to its own budget, 30 % of
every shared daily limit, and to hard caps on R2 that fit beside the connector's worst case:

| Budget, a UTC day | Relay | Free limit |
|---|---|---|
| Worker requests | 30,000, of them at most 5,000 without a device's credential | 100,000 |
| D1 rows written | 30,000 (the janitor, the sweep and these counters included) | 100,000 |
| D1 rows read | 1,500,000 | 5,000,000 |
| R2 Class A (PUTs, lists) | 8,000 (248,000 in 31 days beside the connector's 558,000) | 1 M a month |
| R2 Class B (reads) | 15,000 (465,000 in 31 days beside the connector's 9.3 M) | 10 M a month |
| R2 stored | 0.9 GB | 10 GB |
| Spaces created | 50 | none |

**Layer 1, the relay's own counts, live and always on.** Each isolate counts its requests, D1's rows read and written (D1's own
`meta`, its own counter writes included) and R2's reads and lists in memory, and adds them to the day row (`relay_day`) every 200
requests or 5 minutes, checked as a request arrives; the flush reads the new totals back, so each isolate judges the relay's
count, not only its own, and the batch it sent counts for its day until D1 answers, so a slow flush hides none of it. An answer
counts only for the day it was sent for (one that comes after midnight is the day before's row, never the new day's totals) and
never takes the counts back (an older row answered after a newer one). Bytes, PUTs and creations are exact on their rows: a claim stops at the day's 8,000 PUTs and a creation at
the day's 50 in the statement that writes. A device's counts go into its row only where it is written anyway (its PUT's claim, its
last-seen day) and once when it reaches its cap, so every isolate refuses it from then on. An isolate evicted between flushes loses
its batch: the day row is below the truth by at most 199 requests or 5 minutes of counts per isolate evicted. A flush that D1
committed but answered with an error is sent again, so the row can be above the truth by that batch, and so can the new day's when
a flush sent before UTC midnight fails after it (its batch is sent again as the new day's): the relay brakes early, never late.

**Layer 2, the account as Cloudflare counts it.** The hourly cron asks Cloudflare's GraphQL Analytics API for today's requests of
every Worker, D1's rows and storage, and R2's storage and its operations of the last 31 days: one request an hour, with the
read-only token in the Worker secret `CF_ANALYTICS_TOKEN` beside `CF_ACCOUNT_ID`. Without them nothing is asked and only layer 1
brakes; while the relay is on, that is mailed as `analytics_unset` (or `analytics_failed` when the API doesn't answer as read).
It runs whether the relay is on or off: the connector shares the limits, and `free_half` is its warning too.

**The brake** is one row (`relay_brake`: step, until, reasons) that a crossing isolate or the hourly check sets until 00:00 UTC,
and that each isolate reads at most once a minute. Its steps are cumulative and refuse relay routes only; no connector path ever
reaches them (`relayBrake.test.ts` calls each at every step):
1. *No new devices*: `POST /space` and `POST /join/claim` answer 503 `relay_full`, scope `new_devices`. At 80 % of any relay
   budget, all the day's creations, or 70 % of any shared limit.
2. *No writes*: file PUTs as well, 503 `relay_paused`, scope `writes`; lists and reads go on, so devices still receive. At the
   day's PUTs or rows written, or 85 % of any shared limit.
3. *Off*: every `/v1/sync/` path answers 503 `relay_paused` without a scope, held in memory until it ends without asking D1. At the
   relay's requests, rows read or R2 reads, or 95 % of the shared requests or either of D1's rows.

Every request without a valid credential (`challenge`, `space`, `join/claim`, an unknown path or method, a refused `Origin`, a
missing, forged or refused credential, anything refused before D1 checked one) counts into the day's requests only up to their own
5,000; past it those three routes answer 503 `relay_full` (scope `new_devices`) and the rest count apart, so a flood of them can't
turn the devices' sync off (`brake.ts` floods each kind). Every refusal carries `retry-after`, and the app obeys its scope until
then: refused requests still reach the Worker, so this is what holds the relay to its share.

### Alerts
Through the connector's alert mail and its gate (docs/connector.md › Deploying › Alerts): each kind at most once a UTC day, built
from kinds, numbers and known names only. `free_half` (a shared limit at half or more: its value, the limit, the projection to
00:00 UTC, the relay's share), `relay_budget_half`, `relay_creations_day` (half the day's creations), `relay_new_paused`,
`relay_writes_paused`, `relay_off` (a step, mailed by the isolate that set it right after its request, and by the hourly check
while it holds), `relay_open_pool_used` (an `open` creation the pool refused, with the day's and the standing count),
`sync_open_invalid`, `analytics_unset`, `analytics_failed`, `relay_unanswered` (the relay's part of a cron's check took over 30 s:
the check runs after the connector's janitor whatever the relay does, waits for the relay's findings that long and mails the
connector's without them, so a hung `RELAY` or analytics request holds back none of the connector's alerts, nor `weekly` or
`ready`; the findings stay under `waitUntil`, so a brake they raise after that is still written, not cancelled with the run).
`node apps/connector/scripts/health.mjs --relay` judges the relay's day by the same rules (`healthRules.ts`).

### What the budget can't stop
Requests nobody authenticated can still use up the account's 100,000, as for the connector's own public paths: the relay neither
worsens nor fixes that. Someone with genuine iPhones can use up the relay's own budget (spaces of 8 devices, each at its caps),
which turns the relay off for the day for everyone, never the connector. The GraphQL query names Cloudflare's datasets as
documented; that they answer as read is unverified until the token exists, and any other answer is `analytics_failed`, never a
guess. A per-address rule at Cloudflare's edge would be a Cloudflare change for Philip's OK; not made.

## Rows
D1's rows written bind first: a PUT writes 7 across its claim and confirm (index entries included), measured by D1 itself and
pinned in `relayRows.test.ts`, so a change that writes more fails there and is weighed against the budget. At 7 rows a PUT, the
relay's 30 % of D1's 100,000 rows written a day carries about 320 students at the exam peak. Counts live on the rows: no route
counts file rows, and a claim reads its own file row by key. The counters add a row per flush (the day row), one per creation,
none to a PUT or a last-seen day (the device's row is written anyway), and one when a device reaches its cap. `npx vitest run apps/connector/src/relayRows.test.ts` prints every
route's statements, rows read and rows written on Miniflare's D1, the janitor's and the sweep's runs included.

## Retention and deletion
- **The janitor** runs after the connector's in each cron, within a budget (21 statements, 1,000 rows written a run, and never
  past what is left of the relay's rows written today), and goes on at its next run when it stops. It skips at the brake's step 3 and
  while the switch is off (› Going live). Day rows older than 40 days go with the daily run. Every run: joins whose 10 minutes passed, their key, lookup and deadline
  cleared in one statement through the partial index of open joins (at most 100 a run; a space has one open join, so more than
  that in an hour is far beyond the relay's scale), before the run's rows-written budget and at the brake's step 3 too (not while the switch is off: then nothing runs): at steps 1
  and 2 codes can still be opened but not claimed, and the privacy policy keeps a code's key up to about an hour after its 10 minutes;
  claims abandoned for 10 minutes, found through the partial
  index of pending rows, released as a failed upload is; devices unseen for 90 days (the last one takes its space with it), and
  spaces that had one device for 7 days, `open` ones also after 24 hours alone or more than 14 days without a PUT (the same
  select, so no query more). A run's budget removes three spaces that were alone, or two whose last device went
  unseen, so the hourly runs share the retention: the 25 runs of a day remove 75 lone spaces, more than the day's 50 creations,
  which may all end alone 7 days later. A space falls due at the first Berlin midnight after its 7 or 90 days; at the relay's
  scale (up to 50 lone spaces a day, a few whose devices went unseen) it goes within the 24 hours after. The privacy policy
  promises these deletions "in der Regel" within two days, so it names no exception it can't keep. At 50 lone spaces due at once (and a few whose devices went unseen) the runs leave
  about 5 to spare; a day that loses more (the brake's step 3, the relay's rows written used up, the switch off: › Going live)
  delays the last of them past that.
- **The sweep** deletes R2 objects whose version no file row holds, confirmed or claimed (a Worker that died between R2 and D1, a
  replaced version whose delete didn't run, a taken-over claim's body): a pass at most every 7 days, three list calls
  a run, its cursor kept in D1; only objects R2 took over an hour ago, so a body whose confirm is on its way survives. It runs
  after the janitor, also after one that stopped at its statements, and only while the rows written leave room for its one write.
- **Deletion** (`DELETE /v1/sync/space`, the last device's removal, the janitor) deletes the rows first, in one batch, then the
  objects by the keys those rows held (each file's version and its claim's): nothing is kept, up to the sweep's next pass, but the
  mark of the challenge that made the space or lifted it (its random id and expiry, › Creating a space), which the next creation
  or attested join after its 5 minutes clears. The batch is guarded, so a join, an upgrade or an upload that got its answer before
  is never wiped after it: the last device's removal clears the space's open join with it and deletes only while the space has no
  device, the janitor only while the space still falls due. A claim confirmed between the read of the keys and the batch leaves
  an object no row holds, which that pass deletes.
- **Backups:** D1's Time Travel keeps the relay's database restorable to any minute of the last 7 days on Workers Free, as the
  connector's (docs/connector.md › Residual risks), so a deleted space's rows (token hashes, sealed labels and names, counts) stay
  that long in Cloudflare's backups. The privacy policy says so. Workers Paid keeps 30 days: a move to it changes the policy's
  "bis zu 7 Tage" (the relay's and the connector's) first.

### A cron's D1 queries
Workers Free refuses an invocation's 51st D1 query, and the rest of that run fails with it, the connector's own work included. A
cron's invocation is shared: the connector's janitor, its health check, the alert mail's gate and the relay's part, `waitUntil`
work included, both databases together. Cloudflare counts a `db.batch()` as one query against that limit
(https://developers.cloudflare.com/d1/platform/limits/ › Batch limits); the tally counts every statement of a batch as one, a
margin should that ever change. R2's calls and the analytics' fetch are not D1 queries (R2 counts toward the 1,000 subrequests
to Cloudflare's own services, the fetch toward the 50 subrequests: https://developers.cloudflare.com/workers/platform/limits/).
Counted from the code:

| At most | Daily | Hourly |
|---|---|---|
| The connector's janitor (docs/connector.md › Deletion) | 13 | 4 |
| The health check's reads: the totals, and `android-key`'s status list while that kind is on | 2 | 2 |
| The alert gate: every kind claimed in one statement, the mails recorded in one | 2 | 2 |
| The relay's day: the batch of an isolate from before 00:00 UTC, the brake row | 2 | 2 |
| The relay's janitor: the expired joins 1, then its steps with their selects | 21 | 21 |
| The sweep: its state, a read per list page (3), its cursor | 5 | 5 |
| Day rows older than 40 days | 1 | 0 |
| The relay's flush | 1 | 1 |
| The relay's findings: a flush and the brake row; hourly the brake raised by the analytics | 2 | 3 |
| **Total** | **49** | **40** |

The connector's share is counted first and the relay's janitor gets what is left, 1 to spare. The third trigger, Google's
attestation status list (docs/connector.md › Android key), runs alone in its invocation: one read and at most one write. A janitor's step takes at most 7
statements (a release 4, a device's removal 2 and its space's 5 with it) and starts only while 8 are left, a lone space's
deletion (5, the last step, no select after it) while 5 are, so its selects stay within the 21 too, and the sweep may run after a janitor at 21. The gate takes every kind in one claim and one record because 2
queries a kind, with every kind found at once, would pass 50 on their own share. `cronQueries.test.ts` runs both crons through
the production Worker on Miniflare with every alert kind a run can find at once, a sweep of three full pages, an isolate from the
day before, and the janitor at its most with the sweep after it: an expired join, two abandoned claims and a space's last device
unseen (19 of its 21). It pins 47 daily and 38 hourly, and the status list's run apart. A part that needs a query more fails there and is weighed here.

## Testing
The relay's behaviour is written once, as suites over HTTP (`packages/relay/src/testing/suites`), and runs on the fake (sql.js
and memory, `@studium-autopilot/relay/testing`) and on Miniflare's D1 and R2 (`relayWorld.test.ts`). The contract
(`testing/fake/contract.ts`) runs on the fake and through the production Worker (`relayContract.test.ts`), so the app's tests
against the fake test what the Worker does. The workerd smoke calls every route and sends the largest file the relay takes. The
brake's and the counters' suites (`brake.ts`, `usage.ts`) run several isolates of one relay over one database, an isolate dropped
being its eviction; those that need D1's count of rows read and written run on Miniflare only. `relayBrake.test.ts` runs the
production Worker with every connector route at every step and Cloudflare's analytics stubbed.
Those suites run the R2 adapter in Node, which has no `FixedLengthStream` and reads a body whole instead; the branch production
runs, the stream under the claim's deadline, has its own test in workerd (`relayBucketWorkerd.test.ts`).

## Going live
**Needs Philip's OK**, as every deploy does (docs/connector.md › Deploying). `wrangler.toml`'s top level names the relay's database
and bucket only once both exist, and sets the switch only after that, so connector fixes deploy without the relay: wrangler 4.157
provisions by default, so a block whose resource doesn't exist would have the deploy create the bucket, or a database named
without an id (outside the EU), and a placeholder id would bind a database that doesn't exist. `relaySwitch.test.ts` pins that
(wrangler's own reading of the top level), and `deploy-phase3.sh` stops a real run whose deploy would provision anything or
that sets the relay's switch before naming its database (`resourceRules.ts`, also on wrangler's reading). The dev Worker's blocks
(`[env.dev]`, local only) stay. The script makes neither the database nor the bucket:
1. `wrangler d1 create studium-autopilot-relay --jurisdiction eu`.
2. `wrangler r2 bucket create studium-autopilot-sync --jurisdiction eu --storage-class Standard` (the free tier covers
   Standard only).
3. Both blocks into `wrangler.toml`'s top level, with the id from step 1, and `relaySwitch.test.ts`'s first test to match;
   committed (the deploy refuses a `wrangler.toml` that differs from the commit by more than the connector's own id):
   ```toml
   [[d1_databases]]
   binding = "RELAY"
   database_name = "studium-autopilot-relay"
   database_id = "<the id from step 1>"
   migrations_dir = "migrations/relay"

   [[r2_buckets]]
   binding = "SYNC"
   bucket_name = "studium-autopilot-sync"
   jurisdiction = "eu"
   ```
4. `wrangler d1 migrations apply RELAY --remote --env=""` (`migrations/relay/`). As with the connector's, a migration once
   applied is never edited; a change is a new file that only adds.
5. The analytics token (layer 2): Philip makes a token with only Account Analytics: Read for this account and sets it with
   `wrangler secret put CF_ANALYTICS_TOKEN`, and the account's id with `wrangler secret put CF_ACCOUNT_ID`. The first hourly
   check then mails `free_half` if a limit is at half, and `analytics_failed` if the query doesn't read as `analytics.ts` expects.
   Its first answer settles the four points `analytics.ts`'s header lists (R2 storage's filter, the 31-day range, whether
   `DeleteObjects` is free, the action names): compare its numbers with the dashboard's before relying on the brake's layer 2.
6. `SYNC_RELAY = "on"` under `[vars]`, committed, then the deploy.
7. Devices without an attestation (› Creating a space › `open`), with Philip's OK and only after step 6: `wrangler secret put
   SYNC_OPEN --env=""` with `15x8` (262,144 tries on average: about 4 s on a recent phone, 15 to 20 s on an old one, half a second
   on a PC; from `11x8` to `16x8` are taken), and for linking an assistant `LINK_OPEN` the same way (docs/connector.md › Linking
   without an attestation). Retuned the same way; `wrangler secret delete` switches either off, and the spaces made through it
   keep their limits and run out by their own rules.

Off again: remove the switch and deploy; the routes answer 404 and the data stays. While the switch is off nothing deletes (no
janitor, no sweep, the devices' deletions answered 404; a code open when it goes off keeps its wrapped key past the policy's
hour until it is on again), so the privacy policy's 90 and 7 days and a deletion made offline hold
only while it is on: off for more than a few hours can delay deletions that fell due past the policy's two days (› Retention),
and off for longer than a few days means "Everything gone" below. The brake's step 3 skips the janitor (but the expired joins) and the sweep too, until
it ends at 00:00 UTC, and the relay's rows written used up (step 2 by rows written) leave the janitor nothing but the expired
joins until then; at the relay's scale that comes late on an exam-peak day (design §3a), within the runs to spare. Either reached
early in a UTC day can do the same: clear its cause the same day (Alerts). Everything gone: switch off, remove both
blocks and deploy (a block left naming a deleted bucket would have the next deploy make it again), then delete the bucket's
objects and the bucket, then the database.
