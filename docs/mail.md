# Mail (`packages/uni/src/mail`)

How the app reads the student's university mail and sends mail: IMAP and SMTP over a byte socket (`MailSockets`), the rules
around the password and the mail content, and the choices the code can't explain. The contract is `src/mail/types.ts`, hosts,
folders and limits are in `config.ts` (`MAIL_SERVERS`, `MAIL_FOLDERS`, `MAIL_LIMITS`), and AGENTS.md rule 10 (**Mail**) holds
the safety rules; its rules table names the tests that enforce them.

## Why IMAP and SMTP directly
The university's mail servers speak the standard protocols the university documents for every mail program (Thunderbird,
Apple Mail), so the Postfach is one more such client and keeps their password rules (AGENTS.md rule 10, Philip, 11.11.).
Rejected: the Horde webmail over HTTPS (the university can close it to access from outside its network, and its undocumented
pages break on any change), a relay server of ours (the password and the mail content would pass our server), handing off to
Apple Mail (no Postfach in the app). iOS has no system IMAP API, so the app has a small native module of its own that only
connects to the two fixed servers, upgrades SMTP to TLS and moves bytes; a general TCP library (`react-native-tcp-socket`) would
add native surface, while our own module is smaller and pins the hosts itself. The protocols are TypeScript in `packages/uni`,
tested against scripted servers and run unchanged on Node (the probe) and in the Windows app; IMAP and MIME libraries such as
`imapflow` and `mailparser` need Node's net, tls and Buffer and don't run on Hermes.

## Servers (measured 11.11.2026)
- IMAP `mailserv.uni-tuebingen.de:993`, TLS from the first byte (143 closed), Cyrus IMAP. SMTP submission
  `smtpserv.uni-tuebingen.de:587`, plain until STARTTLS (465 closed), Postfix. The university login is the mail login.
- IMAP offers `AUTH=PLAIN` with `SASL-IR` before login; SMTP offers `AUTH PLAIN` only after STARTTLS.
- The personal namespace is `""` with separator `/`: `INBOX`, `Mail/drafts`, `Mail/sent`, `Mail/trash`, and none carries a
  SPECIAL-USE flag, so sent and drafts come from the names in `MAIL_FOLDERS` when `LIST` flags none.
- A rejected login: IMAP `<tag> NO authentication failure` without a response code, SMTP `535 5.7.8 Error: authentication
  failed: authentication failure`; so a rejection is recognised by its text too.

## The password rule, and why
- **Where it goes.** Only into IMAP `AUTHENTICATE PLAIN` with SASL-IR on the IMAP socket, and into SMTP `AUTH PLAIN` after
  STARTTLS succeeded. Never IMAP `LOGIN`, never anything else. Without STARTTLS in the first EHLO, or when it fails, the login
  stops before any credential is written (`unclear`, or `unavailable` for a 4xx). Bytes that arrive between the STARTTLS answer
  and the handshake stop it too: injected plain text must never read as the server's answer after TLS. A server that offers no
  `AUTH=PLAIN` with `SASL-IR` (SMTP: no `AUTH PLAIN`) gets no password (`unclear`).
- **When it is read.** Through `Credentials.readPassword()` right before that one write, and dropped after. It is never in an
  error, a signature, a trace or a test snapshot; `mailbox.test.ts` and `send.test.ts` check that the encoded credential appears
  in exactly one write per login and the password itself in none.
- **How often.** At most one login per connection; at most one new connection per server in 30 s.
- **The policy.** Every mail login, IMAP and SMTP, runs through `attemptWithPolicy` as service `"mail"` with the device's
  `LoginStateStore`: a rejection locks every service; an unclear result pauses background mail logins for 24 h, as the IdP's
  do. No username or no password sends nothing. A send always counts as a tap.
- **Why.** Wrong passwords count towards the university account's lockout, and the mail servers are the same account's front
  door. A plain-text password on 587 would be readable on any network the phone joins.

## Connections and failures
- One IMAP connection per mailbox, one command at a time through the mail throttle; a send holds the throttle for its whole
  SMTP dialogue. An IMAP login that failed or was refused sticks until `close`, so one mailbox never tries a wrong or locked
  password twice; an outage doesn't stick.
- At most one new connection per server in 30 s, so no bug or outage turns into a stream of logins. For IMAP a call that
  would need a second one sooner is `unavailable`; a send waits out the rest instead, so a student who sends two mails in a
  row sees neither fail.
- An answer the client doesn't recognise is `unknown` with a value-free signature (command and status words only), never an
  empty list. A line or literal over `MAIL_LIMITS` is a protocol error, never buffered.
- A connection lost after the last byte of a mail is `unavailable`, although the server may have taken it: SMTP can't tell.

## Reading a mail
- Every leaf part but the body and its plain or HTML alternative is an attachment, inline images too, so a pasted
  screenshot is never lost when the plain alternative is shown. An attached mail is one attachment, never opened up.
- ISO-8859-1, ISO-8859-15 and Windows-1252 come from the package's own tables (Hermes' TextDecoder knows only UTF-8);
  ISO-8859-1 reads as Windows-1252, as browsers do; an unknown charset reads as UTF-8 with replacement characters.
- HTML is never rendered: the package's own parser turns it into text blocks. Links only to http, https and mailto (any other
  href is plain text). Scripts, styles, forms, frames, media and hidden elements are dropped, and images too: only a non-empty
  alt text stays, and never a tracking pixel's (0 or 1 pixel).
- A body over the limits in `MAIL_LIMITS` is cut and says so (`truncated`).
- Opening a mail in the inbox marks it read (`\Seen`), as a mail program does; in sent and drafts nothing changes. Content
  stays in memory: nothing here stores, logs or reports a subject, an address or a line of a mail.

## Writing and sending
- Bcc only in the SMTP envelope, never in a header. Line breaks in a subject or name become spaces, so no input can add a
  header. EHLO names `[127.0.0.1]`, nothing about the device.
- When the server refuses any recipient, the transaction is reset and nothing is sent (`recipients-refused`).
- Then the same bytes go into the sent folder with `APPEND … (\Seen)`, as the webmail did; a mail SMTP took is `ok` even when
  that copy failed (`savedToSent` says so).

## Live probe
`tools/mailProbe.ts` checks the layer against the real servers with a student's own login, run with Node, never in the
app, and read-only: it opens mail with `BODY.PEEK` and checks that the seen flags didn't change, and on SMTP goes no further
than `MAIL FROM` and `RCPT TO` with the student's own address, then `RSET` and `QUIT`. It never sends a mail: its checks
(`tools/mailChecks.ts`) have no DATA command, and the bundle doesn't contain the code that has one. It prints value-free lines
only (counts, kinds, size buckets, MIME types, reply codes, address domains), never a subject, a name, an address's local part
or a line of a mail. Its login state persists like the canary's, so a rejected password is not sent again until the
credentials change.
- `npm run mail-probe:bundle -w @studium-autopilot/uni` writes `packages/uni/dist/mail-probe.mjs`.
- `node mail-probe.mjs <credentials file> <state dir>`; the credentials file has `username=` and `password=` lines.
- Its sockets (`tools/nodeMailSockets.ts`) connect to `MAIL_SERVERS` only, verify certificates and refuse `startTls` while
  plain bytes are unread.

## In the app (`apps/mobile`)
- **Native sockets** (`modules/mail-socket`): the module fixes both hosts and ports itself (JavaScript names the server's role
  only) and checks the certificate for that host before a byte goes either way. A second after a read's or write's timeout the
  module cancels the connection itself: the stream task's own timeout didn't fire while a TLS handshake waited on a peer that
  never finished it. Plain-text bytes a server slips in after its STARTTLS answer don't come out as TLS data; they break the
  handshake. Measured on the Mac: badssl.com's wrong-host, self-signed and expired certificates fail in 0.5 s, a
  fake server that appends a plain line to its "220" fails the handshake, the university's servers pass. In a binary without
  the module the Postfach says it comes with the next app version, and the rest of the app keeps getting over-the-air updates.
- **Android** (`modules/mail-socket/android`): the same module function for function and error code for error code, so
  `src/native/mailSockets.ts` doesn't know the platform. Its core is plain JVM Kotlin without `android.*`, so the promises above
  are tested with JUnit on any JDK (`android/jvm-test`, `./gradlew test`, by hand) against local fake servers with certificates
  made for each run. Android's `SSLSocket` checks no host name (developer.android.com/privacy-and-security/security-ssl), so
  the module's own trust manager runs inside the handshake: the system's evaluation (the default `TrustManagerFactory`, the
  system CAs as the Network Security Config allows them; from API 24 no user-added CA), then the fixed host name against the
  certificate's DNS names (RFC 6125, at most one left-most wildcard label). Rejected: `endpointIdentificationAlgorithm =
  "HTTPS"`, which leaves the check to the platform's TLS provider, so a JVM test wouldn't show what Conscrypt does on the phone,
  and `HttpsURLConnection`'s default verifier, which is a different one on the JVM. Beyond iOS it refuses STARTTLS while
  plain-text bytes wait unread, and before STARTTLS it sends only whole EHLO, HELO, STARTTLS, NOOP, RSET and QUIT lines and
  closes the connection on anything else, so no JavaScript bug puts a credential on the plain connection. A Java socket has no
  write timeout: a write the server doesn't take up ends at the watchdog, a second after its timeout. `mailSockets.parity.test.ts`
  holds the Swift and Kotlin modules and the interface `mailSockets.ts` calls to one API, one set of codes and the same hosts.
- **Android's calls never wait on Expo's queue.** Expo runs every plain async function of every module on one thread, so a read
  that waits out its timeout there would hold up every other module's calls; each of the module's five functions is a
  `Coroutine` that moves to the IO pool at once (`MailCalls`). What only a device shows is tested on the emulator
  (`android/src/androidTest`, `./gradlew :mail-socket:connectedAndroidTest` from the prebuilt `apps/mobile/android`, by hand):
  Android's own TLS and trust store refuse a wrong-host, self-signed or unknown-CA certificate before a byte goes either way,
  the app's module uses the Network Security Config's system CAs only, the queue stays free, and, by hand with a root shell, a
  CA the user added is refused (`UserCaTest`). With `-e realHosts 1` the same module passes the university's servers' handshakes
  without a login (`RealHostsTest`: greetings, EHLO and STARTTLS, never AUTH).
- **Which mailbox** (`services/mail.ts`): the demo's (`docs/demo.md`) in demo mode, also in a binary without the module; else
  the stored Uni-Login through the mail login policy. None without a stored login, none after the university refused it (the
  lock card). A login refused by the mail server changes the login state, and the store publishes a new snapshot at
  once, so Einstellungen and the lock cards say so.
- **When it talks to the server:** opening the Postfach (a list loaded under a minute ago is shown as it is), pulling, "Ältere
  laden", opening a mail or an attachment, sending. Nothing in the background, no notifications, nothing on the lock screen.
  The connection closes (LOGOUT) after five minutes without a mail action. It stays across the background (an idle one is
  checked with NOOP before use): closing there would make a quick return wait out the 30 s between two connections. Pulling
  after a failed login closes the mailbox first, so the pull really tries again.
- **What stays on the device:** the lists and the last opened mails in memory only, never in the database, a log, a crash
  report or a backup. The sending address the student used last is in the Keychain and goes on signing out.
- **Attachments** (Philip, 11.11.: "ansehen, teilen"): a tap fetches the attachment once into the Caches folder (never backed
  up) and opens it in QuickLook, whose share button reaches "In Dateien sichern", GoodNotes and the rest. The mail page deletes
  its files when it closes; the app empties the whole folder at every launch and on signing out. An attachment isn't a document
  of the student's folder: it is part of a mail, as the webmail's preview was, and what a student keeps goes where they share
  it to.
- **Attachments on Android** go to the app the student's tap opens, read only, through the document-files module's own provider
  (`AttachmentProvider.kt`), never the app's general one. Its only path is the attachments folder in the cache, so no content URI
  names the database or any other file of the app, and it isn't exported: another app reads an attachment only through the
  tap's grant, which ends with that app's task. Sharing goes through that app's own share, as on iOS through QuickLook's: the
  grant passes on to the app the student picks there. Nothing leaves without the student's tap. The folder is emptied as on
  iOS.
- **Writing:** addresses are checked for their form only; the server says which recipients it refuses, and the sheet keeps
  everything typed.

## Not in this package
IDLE and push, moving, deleting and flagging mails (only `\Seen` on open), saving drafts, server-side search, HTML or
formatted mail to send, S/MIME and PGP, internationalised addresses (SMTPUTF8), COMPRESS, watching UIDVALIDITY. Reading
covers what students get; the Postfach sends plain text.
