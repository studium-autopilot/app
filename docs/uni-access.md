# University access (`packages/uni`)

How the app talks to ILIAS (Ovidius), the university IdP and Alma: the rules it keeps there and why. AGENTS.md rule 10 holds the
safety rules; "Nothing on ILIAS or Alma gets lost" is AGENTS.md's paragraph of that name. Mail has its own doc, `docs/mail.md`;
the canteens are `docs/mensa.md`.

## Safety rules, and why
| Rule | Why |
|---|---|
| Each session reaches only its service's hosts, on the request URL and the final URL. | A redirect can't carry one service's data to another host, and a page from a foreign host is never parsed as ours. |
| The timeout probe is one anonymous GET of the university's website, only after an ILIAS or Alma request got no answer, reused for 5 minutes. | Telling a closed network from being offline must never carry anything of a login, nor become a request of its own on every refresh. |
| A closed university network (`vpn-required`) neither locks nor pauses a login. | The password was never judged; the next refresh tries again as before. |
| The password POST doesn't follow redirects itself. | A 307/308 would resend the body, password included, to wherever it points. |
| The password is read (`Credentials.readPassword`) right before the POST, never earlier. | It stays out of long-lived objects, traces and errors. |
| Never POST an empty password; a missing one is not `rejected`. | An empty attempt counts as a failed attempt at the IdP; a missing password is a setup state and must not lock anything. |
| Never auto-consent. | Consent is the student's decision; MFA needs the student. |
| A definite rejection locks every service until the credentials change. | Repeated wrong passwords lock the university account. |
| An unclear result pauses background logins of that service for 24 h; a tap may still try. | An unknown page may be a warning, maintenance, a new flow or a changed rejection page; retrying on every refresh could lock the account. |
| Consent and MFA hold background logins of that service until a tap logs in. | Only the student can answer them. |
| Credentials are stored only after ILIAS accepted them. | So Alma, whose lockout rules are unknown, never sees an unchecked password. |
| Mail logins run through the same policy. | The mail servers are the same university account. |
| Throttle ILIAS and Alma. | Load on the university's servers: about what PFERD does by default (one request after the other, measured at 3.5/s), never more (Philip, 14.12.). |
| `429` and `5xx` (Alma also `403`) end the work as `unavailable`; nothing retries inside the package. | The caller decides when to come back; no request storms against a server that is struggling. |
| Errors and signatures carry no bodies, URLs with queries, form values, cookies or titles. | Feed URLs and download links carry tokens, course titles can contain enrolment passwords; logs and crash reports must not. |
| Readers fail closed: an unrecognised page is `unknown`, never an empty list. | A changed ILIAS page must not look like "this folder is empty" and make the sync drop files. |
| Packages never produce lock-screen text. Course and assignment titles stay in memory and in the Files tree. | Titles can contain names and passwords. |
| Alma runs never overlap and always log out and clear Alma's cookies. | All work shares one transport and its cookie jar, so one run's logout would end another's session; an open Alma session should not linger on the device. |

## Transport contract
The contract every transport keeps is the comment in `src/http/transport.ts`. What it can't show:
- **Cookies belong to the transport**, never the platform: expo/fetch would carry the first URL's cookies to the next host over a
  redirect and can't forget one host's cookies. `clearCookies(hosts)` must really forget every cookie of those hosts: a verifying
  login relies on it to send the password instead of riding an old IdP session.
- **Redirects.** A transport that cannot return a 3xx itself (`manual`) must throw, never follow: the password POST relies on it.
- **Limits.** A host the app hasn't heard from for a while gets a short first-answer limit instead of the whole one; one that
  answered gets the whole limit, so a slow page in the middle of a sync is waited for as before. The app's first request of a
  refresh after a while (the feeds, the documents' first listing) is the one that meets a closed network, so that is where the
  wait shrinks. The measured first byte is far below it. A timeout is never a login result: it neither locks nor pauses a login.

## Using sessions and logins
One transport for the app; one throttle per service shared by all its sessions, or the limits add up across overlapping work;
one session per service; one timeout probe and one `HostContact` for the app. `apps/mobile/src/services/uniAccess.ts` wires them.
- **Connecting.** Only `ok` with `passwordSent` verifies the password. The app verifies against a login state of its own and
  takes that state over only with the accepted credentials, so a typo never locks or pauses the login that is already stored.
- **Policy.** "Background" is the refresh at app start and the background task; a tap is "user". Only `rejected` gets a lock
  card in the app ("Neu verbinden"); with `interactive` and `paused` the pages keep the last state, and the refresh line and
  Einstellungen say why. `LoginState` is device-local, never synced.
- **Feeds.** The links are discovered through the login when the student connects and then fetched without one, so background
  refresh needs no password. A renewal counts from the attempt: a feed that fails for another reason must not log in every hour.

## Outside the university network (eduVPN)
The university (ZDV) lets connections from outside its network reach ILIAS and Alma only through eduVPN with two-factor login,
"until further notice". They time out: no refusal, no error page. Open from anywhere: the website, the IdP and mail (measured
from a server outside the network). The app fetches everything on the device, so it works where the device is on eduVPN (a full
tunnel, which expires after 20 h) or, presumably, on campus (not verified for eduroam).
- **Where it shows.** `vpn-required` goes the way a timeout did: the sync and a tap download stop with it, the logins return
  `unavailable` (the Shibboleth login times out at its first request, ILIAS's `shib_login.php`, before any password is read;
  Alma's at its start page), feeds and client reads throw it. Each session is one service's, so whatever came back
  `vpn-required` came from the service the caller asked; the app names only the services its steps found closed
 and words it (`apps/mobile/src/runtime/eduVpn.ts`; eduVPN notice).
- **Temporary.** The reading exists only because of the block. When the ZDV lifts it, remove it (the probe, `vpn-required` and
  the app's hint; the note is at `http/session.ts` `explain`): afterwards an ILIAS or Alma server that hangs while the website
  answers would still tell the student to connect eduVPN. Until then that hang reads the same as the closed network, so the hint
  also tells a student already connected that the server isn't answering.
- **Load.** One wait per request as before, one probe for all the timeouts of five minutes, no retry, and timeouts never lock or pause a login.

## ILIAS readers
The markup anchors are in `packages/uni/fixtures/ilias-markup.md` and each reader's file. A media pool's rows-per-page links
(`…_trows=`) change the account's preference, so they are never followed.

## For the document sync
- Only an `ok` listing may mark files as gone. `unknown`, `login-failed` and `unavailable` keep what the sync knew; `no-access`
  and `not-found` mean the container itself went away. An `ok` empty list is a real empty container.
- Page-video URLs carry a short-lived token: download right after listing. A page video on another host is a link with its
  `https` address and is never downloaded: the host allowlist stays.
- Titles, descriptions, block titles and the memberships headings come out of the readers without a course join password
  (`passwordFree`): cut before a clear marker, other text exactly as ILIAS wrote it, so stored titles don't churn.
- Groups with `member: false` show only ILIAS's join page, or have no link at all (closed groups, groups whose sign-up hasn't
  opened). Items without a link are never visited or downloaded. Sessions without any property had empty pages in every
  measurement.

## Live canary
`tools/canary.ts` runs the readers once a day against the real ILIAS, IdP and Alma with a student's own login, on a server
(oracle), never in the app. It is read-only, with the app's throttles: it reads what the app's crawl reads, downloads the
smallest listed file once (deleted at once), reads both calendar feeds and Alma's "Belegungen", and logs out. Every result the
app couldn't use, and every listed object type the app doesn't know, becomes one value-free line in the hint file; outages are
no alert. A Belegungen unit the reader doesn't model alerts as `unknown-unit`. Its login state persists, so a rejected password
is never sent again until the credentials change.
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
