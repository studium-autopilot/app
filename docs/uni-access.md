# University access (`packages/uni`)

How the app talks to ILIAS (Ovidius), the university IdP and Alma: the rules it keeps there and why. AGENTS.md rule 10 holds the
safety rules; "Nothing on ILIAS or Alma gets lost" is AGENTS.md's paragraph of that name. Hosts, paths, throttles and limits are in `src/config.ts`,
the transport contract in `src/http/transport.ts`, measured markup facts in `packages/uni/fixtures/ilias-markup.md`. The ICS
layer (`src/ics`) and the document sync (`docs/documents.md`) build on this. Mail (IMAP and SMTP, `src/mail`) has its own doc,
`docs/mail.md` (its servers, the password rule, reading and sending); the canteens are `docs/mensa.md`.

## Safety rules, and why
| Rule | Where | Why |
|---|---|---|
| Each session belongs to one service and reaches only its hosts (ILIAS: ovidius + idp, Alma: alma, Mensa: www.my-stuwe.de, the university's website: uni-tuebingen.de), checked on the request URL and on the final URL after redirects. | `createSession` | A redirect can't carry one service's data to another host, and a page from a foreign host is never parsed as ours. |
| The timeout probe asks the university's website only after an ILIAS or Alma request got no answer at all, with one anonymous GET (no cookie sent or kept, no redirect followed, no form) of `UNI_WEB_PROBE_URL` through its own `uni-web` session and throttle (1 request at a time, 1 s apart). An answer is reused for 5 minutes and shared by timeouts that come together. | `createTimeoutProbe`, `createSession` | Telling a closed network from being offline must never carry anything of a login, nor become a request of its own on every refresh. |
| A closed university network (`vpn-required`) is `unavailable` for the policy: it neither locks nor pauses a login, and nothing retries it. | `login/policy.ts`, the readers | The password was never judged; the next refresh tries again as before. |
| The password POST uses `redirect: "manual"`; its Location is resolved, checked against the allowlist and followed as a GET. | Shibboleth and Alma login | A 307/308 would resend the body, password included, to wherever it points. |
| The password is read (`Credentials.readPassword`) right before the POST, never earlier. | login flows | It stays out of long-lived objects, traces and errors. |
| Never POST an empty password. No username or no password is `missing-credentials`, not `rejected`. | login flows | An empty attempt counts as a failed attempt at the IdP; a missing password is a setup state and must not lock anything. |
| Never auto-consent; consent and MFA pages end the login as `interactive`. | page classifier, login flows | Consent is the student's decision; MFA needs the student. |
| A definite rejection locks every service on this device until the credentials change. | `login/policy.ts` | Repeated wrong passwords lock the university account. |
| An unclear result (unknown page, form shown again without an error) pauses background logins of that service for 24 h; a tap may still try. | `login/policy.ts` | An unknown page may be a warning, maintenance, a new flow or a changed rejection page; retrying on every refresh could lock the account. |
| Consent and MFA hold background logins of that service until a tap logs in. | `login/policy.ts` | Only the student can answer them. |
| The app stores credentials only after ILIAS accepted them with the password actually sent. | app (`services/login.ts`) | So Alma, whose lockout rules are unknown, never sees an unchecked password. |
| Mail is one more service (`"mail"`): IMAP and SMTP logins run through the same policy, so a rejected mail password locks every service and an unclear one pauses background mail logins for 24 h. | `createImapMailbox`, `attemptWithPolicy` | The mail servers are the same university account. |
| The mail password, the mail sockets and their limits: AGENTS.md rule 10 (**Mail**) and `docs/mail.md` → The password rule, and why (only IMAP `AUTHENTICATE PLAIN` and SMTP `AUTH PLAIN` after TLS, never IMAP `LOGIN`; sockets only to `MAIL_SERVERS` with the certificate checked; at most one login per connection, one new connection per server in 30 s). One IMAP command at a time, starts ≥ 400 ms apart; a send holds the slot for its SMTP dialogue. | `openImap`, `openSmtp`, native module, `tools/nodeMailSockets.ts`, `THROTTLE.mail` | A plain-text password on port 587 would be readable on any network the phone joins; no redirect or bug can carry the login elsewhere; no outage turns into a stream of logins; load on the mail servers, like ILIAS. |
| Throttle: ILIAS at most 4 requests in flight and starts at least 250 ms apart (≤ 4/s); Alma 1 request per 2 s. A request keeps its slot across redirects. | `THROTTLE`, `createThrottle` | Load on the university's servers: about what PFERD does by default (one request after the other, measured at 3.5/s), never more (Philip, 14.12.). |
| `429` and `5xx` (Alma also `403`) end the work as `unavailable` with `Retry-After` seconds when sent. Nothing retries inside the package. | `unavailableStatus` | The caller decides when to come back; no request storms against a server that is struggling. |
| Errors and signatures carry no bodies, URLs with queries, form values, cookies or titles. Signatures are counts and class-level facts. | `UniError`, `pageSignature`, `almaSignature`, login traces, mail signatures (command and status words) | Feed URLs and download links carry tokens, course titles can contain enrolment passwords; logs and crash reports must not. |
| Readers fail closed: a page they don't recognise is `unknown`, never an empty list. | all readers | A changed ILIAS page must not look like "this folder is empty" and make the sync drop files. |
| Packages never produce lock-screen text. Course and assignment titles stay in memory and in the Files tree. | app | Titles can contain names and passwords. |
| Alma runs never overlap anywhere in the app and always log out (`type=4`) and clear Alma's cookies at the end. | `createAlma`, the app's one `RunQueue` | All work shares one transport and its cookie jar, so one run's logout would end another's session; an open Alma session should not linger on the device. |

## Transport contract
The contract every transport keeps is the comment in `src/http/transport.ts`; the app passes `expo/fetch` to
`createFetchTransport`, the live canary Node's fetch. What it can't show:
- **Cookies belong to the transport**, never the platform: every hop goes out with `credentials: "omit"`, and the JS jar keeps
  them in memory. expo/fetch would carry the first URL's cookies to the next host over a redirect and can't forget one host's
  cookies. `clearCookies(hosts)` must really forget every cookie of those hosts: a verifying login relies on it to send the
  password instead of riding an old IdP session.
- **Redirects.** A transport that cannot return a 3xx itself (`manual`) must throw, never follow: the password POST relies on
  it. The session refuses an empty final URL as `protocol`.
- **Limits.** Pages 60 s and files 5 min in all (`LIMITS`); a file also ends after 60 s without any answer. A session with a `HostContact` (one per app, shared by the ILIAS and
  Alma sessions) gives a host it hasn't heard from for 5 minutes 15 s for its first answer (`LIMITS.firstAnswerTimeoutMs`)
  instead of the whole limit; one that answered within that time gets the whole limit, so a slow page in the middle of a sync is
  waited for as before. The app's first request of a refresh after a while (the feeds, the documents' first listing) is the one
  that meets a closed network, so that is where the wait shrinks: 15 s instead of 60. The measured first byte is far below it.
  The fetch transport ends a request at its limit in JS too, whether or not the platform honours the abort: a fetch that ignores
  it can't hold a refresh. The central data's plain `get` has the same first-answer limit (15 s) and 60 s in all. A timeout is
  never a login result: a login that times out returns `unavailable` (`timeout` or `vpn-required`), which neither locks nor
  pauses it.

## Using sessions and logins
One transport for the app; one throttle per service shared by all its sessions, or the limits add up across overlapping work;
one session per service; one timeout probe and one `HostContact` for the app. `apps/mobile/src/services/uniAccess.ts` wires them.
- **Connecting.** After the student enters credentials the app runs `verifyCredentials`: it resets the login state, clears the
  cookies and logs in as a `user` attempt. Only `ok` with `passwordSent` verifies the password. The app runs it against a login
  state of its own and takes that state over only with the accepted credentials, so a typo never locks or pauses the login that
  is already stored.
- **Policy.** "Background" is the refresh at app start and the background task; a tap is "user". Only `rejected` gets a lock
  card in the app ("Neu verbinden"); with `interactive` and `paused` the pages keep the last state, and the refresh line and
  Einstellungen say why. `LoginState` is device-local, never synced.
- **One login at a time.** ILIAS and Alma logins take turns app-wide (`Throttles.logins`), so work on both at once (Belegungen
  beside the documents) never sends the password to the second service before the first one's answer is in the login state: a
  rejected password is sent once, not once per service.
- **Alma.** Every run logs in through the policy, does its GETs and logs out in every exit; runs of different pieces of work wait
  for each other (the app's one `createRunQueue()`). The page "Belegungen" (`enrollments()`, Mein Studium → Belegungen und
  Prüfungsanmeldungen) is read only in the shapes measured on real pages: the empty list (`fixtures/alma/enrollments-empty.html`)
  and Alma's units of exam registrations (`fixtures/alma/enrollments-exam.html`, anonymised: every value invented). A unit of
  another kind, or an exam unit without its status, is kept under its caption, never dropped and never read as an exam state; a
  table outside the units makes the page `unknown`, so the app never shows a state it guessed. The app reads it once a day
  (`services/enrollments.ts`).
- **Feeds.** The links are discovered through the login when the student connects and then fetched without one, so background
  refresh needs no password. `renewFeedLink` gets a new link when the stored one stops working, at most once per feed per 24 h,
  counted from the attempt: a feed that fails for another reason must not log in every hour.

## Outside the university network (eduVPN)
The university (ZDV) lets connections from outside its network reach ILIAS and Alma only through eduVPN with two-factor login,
"until further notice". They time out: no refusal, no error page. Open from anywhere: the website, the IdP and mail (measured
from a server outside the network). The app fetches everything on the device, so it works where the device is on eduVPN (a full
tunnel, which expires after 20 h) or, presumably, on campus (not verified for eduroam).
- **Deciding.** Only a request of an ILIAS or Alma session that got no answer at all within its limit asks the probe: the
  website answered (any status, even one too large to read), and the error becomes `vpn-required` for that host; the website was
  silent too, and the timeout stays, which every caller reads as offline. A timeout after an answer (a slow body), a network
  error or an abort never asks, and an abort while the probe runs ends that request at once as `aborted`. Sessions without a
  probe (the Mensa, the canary) keep plain timeouts.
- **Where it shows.** `vpn-required` goes the way a timeout did: the sync and a tap download stop with it, the logins return
  `unavailable` (the Shibboleth login times out at its first request, ILIAS's `shib_login.php`, before any password is read;
  Alma's at its start page), feeds and client reads throw it. Each session is one service's, so whatever came back
  `vpn-required` came from the service the caller asked; the app names only the services its steps found closed
  (docs/app-data.md → Refresh) and words it (`apps/mobile/src/runtime/eduVpn.ts`; docs/screens.md → Heute, eduVPN notice).
- **Temporary.** The reading exists only because of the block. When the ZDV lifts it, remove it (the probe, `vpn-required` and
  the app's hint; the note is at `http/session.ts` `explain`): afterwards an ILIAS or Alma server that hangs while the website
  answers would still tell the student to connect eduVPN. Until then that hang reads the same as the closed network, so the hint
  also tells a student already connected that the server isn't answering.
- **Load.** One wait per request as before, one probe for all the timeouts of five minutes, no retry, and timeouts never lock or pause a login.

## ILIAS readers
Every reader fails closed; the markup anchors are in `fixtures/ilias-markup.md` and each reader's file. `ok` only when:
- `readContainer`: the page is the requested object (permalink matches), the content tab is active, every object link in the
  centre column outside page-editor text (`ilc_*`) is an item or the page itself, every list row has a title the reader knows,
  and the listed files are not all missing their type property. A silent redirect to the root is `not-found`. Objects ILIAS lists
  without a link are items with `url: null`.
- `readMediaPool`: the pool's permalink matches, the content tab is active, the breadcrumb ends at the requested folder (none for
  the root), there is exactly one pool table, every row has a title link the reader knows and names this pool, no folder is the
  page or one above it, and the footer ("(1 - 40 von 203)") agrees with the rows read; more rows than shown need the table's
  next-page link. The rows-per-page links (`…_trows=`) change the account's preference and are never followed.
- `readCoursePage` (the page-editor text above the items): only as part of an `ok` container listing; course passwords are cut
  out, links kept as http(s) or by scheme only (docs/documents.md).
- `readMemberships`: every `crs`/`grp` link in the centre column was read.
- `readSubscriptionModalUrl`, `readCalendarFeedLink`: a same-origin modal URL; at least one feed link.

## For the document sync
- Only an `ok` listing may mark files as gone. `unknown`, `login-failed` and `unavailable` keep what the sync knew; `no-access`
  and `not-found` mean the container itself went away. An `ok` empty list is a real empty container.
- Media pools are read only at their measured addresses (`goto.php/mep/<ref>`, a folder's `cmd=listMedia` page), page after
  page through the table's next-page link (at most 30 pages); each page must continue where the last stopped with the same
  total, else the listing is `unknown`. A pool's objects are links that open ILIAS's preview; `download` refuses them, as it
  does a video on another host.
- Page-video URLs carry a short-lived token: download right after listing. A page video on another host is a link with its
  `https` address and is never downloaded: the host allowlist stays.
- An object's ref id comes from its permalink or `target=<type>_<ref>`, else from the **last** `ref_id` of its link, as PHP reads
  it: a test links `ref_id=<course>&ref_id=<test>`, and the first would make it the page itself.
- Titles, descriptions, block titles and the memberships headings come out of the readers without a course join password
  (`passwordFree`): cut before a clear marker, other text exactly as ILIAS wrote it, so stored titles don't churn.
- Groups with `member: false` show only ILIAS's join page, or have no link at all (closed groups, groups whose sign-up hasn't
  opened). Items without a link are never visited or downloaded. Sessions without any property had empty pages in every
  measurement.

## Live canary
`tools/canary.ts` runs the readers once a day against the real ILIAS, IdP and Alma with a student's own login, on a server
(oracle), never in the app. It is read-only, with the app's throttles: it reads what the app's crawl reads (at most 400
containers), downloads the smallest listed file once (deleted at once), reads both calendar feeds and Alma's "Belegungen", and
logs out. Every result the app couldn't use, and every listed object type the app doesn't know, becomes one value-free line in
the hint file; outages are no alert. A Belegungen unit the reader doesn't model alerts as `unknown-unit`. Its login state persists, so a rejected password is never
sent again until the credentials change.
- `pnpm --filter @studium-autopilot/uni run canary:bundle` writes `packages/uni/dist/canary.mjs`; copy it to the server after every
  change to `packages/uni` that ships.
- `node canary.mjs <credentials file> <state dir> [hint file] [keep folder]`; the credentials file has `username=` and
  `password=` lines.
- With a keep folder (`tools/keep.ts`), every ILIAS and Alma page and both feeds are kept next to what the readers made of
  them, one folder per source (mode 0700, files 0600), for the server's daily completeness scan: what a page shows but no reader
  returned is a finding (rule in `AGENTS.md`). The scan deletes them after checking; nothing of it reaches the hint file.
- It uses the app's fetch transport over Node's fetch, so it catches reader and flow changes, never an iOS-only transport
  problem.

## Live probes by agents
Reading ILIAS and Alma needs no OK from Philip, without a login and with his (09.11.: "yes as often as agents need"), as
long as it stays what the canary does: read only, the app's throttles (ILIAS ≤ 4 at once and ≥ 250 ms apart, Alma one
request per 2 s), never submit, register, consent or change anything in his account, and at the end log out of each
service through its own logout. The password comes only from the encrypted credential on oracle (`ilias`, as the
canary's), never printed. Kept pages stay private (oracle or `%TEMP%`) and are anonymised before they become fixtures.
After a rejected password or an unclear login result, stop: the 24 h pause applies to agents too.

## Not in this package
Checking the account initials in the metabar, SP and IdP logout URLs, a synced "password rejected" marker, exercise and
assignment readers, a generic form API for callers, Alma grades. The plugin's account
check guarded shared Obsidian vaults; on a phone the device's own login state is enough, and the rest isn't in v1.
