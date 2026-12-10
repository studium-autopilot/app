# Mirror to the student's own server (`packages/uni/src/documents/mirror*`, `apps/mobile/src/services/mirror/`)

With the student's consent the app copies the ILIAS documents it downloaded to a WebDAV server the student owns (their own VPS,
a Nextcloud), so that a program there can hand them to the student's AI agent ("get me the slides of chapter 3"). The phone stays
the only ILIAS client: the AI connector can't reach ILIAS (eduVPN only) and can't wake the phone. The server only receives
copies; nothing goes through our servers. The MCP server for that side is in `selfhost/` (its README).

The privacy rules (consent first, only to the address entered, only below `studium-autopilot/`, HTTPS without cookies or
redirects, the password, what never goes, no push while signed out or in demo mode, a push never fails a refresh) are AGENTS.md
rule 10 › **Mirror**; the tests that hold them are in its row of the rules table. This doc keeps the contract with the student's
server and the reasons.

## On the server
```
<address>/studium-autopilot/
  blobs/<sha256>      the bytes of one file, named by the SHA-256 of those bytes (lowercase hex)
  manifest.json       the tree
```
Plain WebDAV (MKCOL, PUT, HEAD, GET, DELETE), so any WebDAV server works: rclone serve webdav, Caddy, Nextcloud. Blobs are
named by their content: a rename or move in ILIAS changes only the manifest, an interrupted push just runs again, two files with
the same bytes are one blob.

**Manifest**, format 1 (a server refuses another format rather than guess), one file per line, keys in a fixed order, files
sorted by path, so the same tree gives the same bytes and an unchanged tree sends nothing:
```json
{"format":1,"writer":"<this device's id>","pending":2,"files":[
{"path":"S100 Mathematik I/Folien/S100 Kapitel 3.pdf","sha256":"…","size":1234567,"module":"S100","title":"Kapitel 3",
 "iliasId":"4711","iliasUrl":"https://ovidius…/goto.php?target=fold_4711","changed":"2026-11-20","newPages":[[5,7]],"removed":false,"edited":false}
]}
```
What a server may rely on:
- `path` is metadata only (the place in the student's folder without `Documents/`): a server reads bytes only from `blobs/`.
- The manifest names only files whose blob is up; `pending` counts the rest. A blob goes (DELETE) only after a manifest that no
  longer names it is up: until then the old one names it.
- `iliasUrl` is the ILIAS page of the file's folder, `changed` ILIAS's change date, `newPages` the pages changed since the student
  last opened the file (`"unknown"` without page texts, null without a new version), `removed` gone from ILIAS (the file stays),
  `edited` the student changed the file (its hash isn't the download's).
- `writer` is one device: one device per server folder (The app side).

## What
- **Each downloaded ILIAS file** on disk and not deleted by the student, at most 50 MB, no video, under the name the sync gave it
  (documents.md › Tree and names). The limit is the automatic download limit, so a file a tap fetched beyond it stays on the
  device; it also bounds the upload's memory (HTTP).
- **As it is on disk:** a file the student annotated goes with its own hash (`edited`). An upload names the blob by the hash of
  the very bytes it sends, so a file changed in between goes under its new hash, never under a wrong one.
- **Not the student's own files** (`ownFiles.ts`): no row holds them, they have no ILIAS id or link, and the module folder is
  where students put scans and personal papers too; the consent names ILIAS's documents only. A download the student edited
  stays in the mirror until a new version goes next to it ("(neue Fassung)"); then the edited one is an own file (documents.md ›
  The student's own files) and leaves the mirror, and the new version takes its place.

## A push (`services/mirror/push.ts`)
A queue of its own, never part of the document sync, and never failing a refresh.
- **No push** while signed out of ILIAS (the downloads are gone; the server's copy stays as it was); in demo mode (the demo's
  invented files would take the place of the student's), except to the web harness's stand-in; while the files move between the
  device and iCloud Drive (their paths change under the push).
- **An unchanged tree sends no request at all.** A problem from the last push makes the next one ask the server again: only the
  server can tell that a wrong password or another device's manifest is settled.
- **It never deletes what it didn't write:** only blobs this device knows it uploaded or found, or that the server's last manifest
  of its own (or, on taking over, the other device's) named.
- **A large file never holds back the small ones:** an upload that doesn't fit the time left is skipped, not waited for, so it
  goes in the foreground's longer budget while the smaller ones behind it still go in the background task.
- **`unreachable` is no warning,** the queue only waits: a tailnet-only server can't be reached while eduVPN is on, since iOS
  allows one VPN at a time. Every other problem (`login`, `full`, `server`, `other-device`, `app`) warns.

## HTTP (`native/mirrorHttp.ts`)
- **Password:** in the Keychain after first unlock and on this device only, so the background task reads it while the phone is
  locked and it never reaches another device or a backup. A new install, leaving the demo and "Server entfernen" delete it.
- **No streaming upload:** expo/fetch (SDK 58) reads a body, an expo-file-system `File` too, into memory before it sends it
  (`normalizeBodyInitAsync` → `blobToArrayBufferAsync`), so a 50 MB file costs about twice that in memory for the moment of its
  upload, one at a time. expo-file-system's `File.upload` / `UploadTask` streams from the file through a background URLSession,
  but follows redirects, keeps cookies (the default session configuration) and doesn't report the final URL, so it can't keep
  rule 10 (no redirect, no cookies, an answer from another address counts as none); the legacy `uploadAsync` has the same
  session (checked in `node_modules`). A native module of our own could stream within the rules if memory ever matters.

## The app side (`state/mirror.ts`, `screens/settings/Mirror*`)
- **Consent first:** the sheet `/eigener-server` shows the whole consent before its button (what goes, to where and not through
  our server, readable on the student's server and by whoever runs it, what never goes, how to stop and delete). "Verbindung
  prüfen" stores nothing; "Zustimmen und einschalten" checks again and only then stores address, user, password and the consent
  and switches on.
- **What stays on the server:** off stops pushing and "Server entfernen" forgets address, user, password and consent; the copy
  on the server stays in both cases. A new address or user forgets what the old server held. "Auf dem Server löschen" deletes
  `studium-autopilot/` and switches off; unreachable, it says so and nothing changes.
- **One device per server folder.** The manifest names its writer (a random id made at setup). A second device finds the first
  one's manifest and leaves it alone (at setup no failure: the switch goes on and Einstellungen offers to take over); "Dieses
  Gerät übernehmen" writes its own over it and deletes the blobs only the other's named, after which the other device stops
  (`other-device`) until it takes over again.
- **Proof:** the web harness's stand-in WebDAV server (`native/webMirror.ts`, `node scripts/web-shot.mjs --mirror up|offline|full|
  login|other-device|slow`; the commands are in the verify-app feature `einst-mirror`) and the tests in AGENTS.md's rules table,
  row 10, plus `packages/uni/src/documents/mirrorManifest.test.ts` and `mirrorPlan.test.ts`. A real WebDAV server only on a
  device.
