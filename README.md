# Studium Autopilot

**The study app for the University of Tübingen.** One university login brings course files from ILIAS, deadlines, exams
and the timetable, grades and ECTS, flashcards, Mensa menus and university mail into one place — on iPhone, iPad, Mac
and Windows, with Android built from the same codebase. It bundles **155 examination-regulation catalogs across 114
programmes in 29 departments** (Bachelor, Master, Lehramt, Nebenfach) and works for every other programme at the
university too.

[![App Store: iPhone, iPad, Mac](https://img.shields.io/badge/App_Store-iPhone_·_iPad_·_Mac-2763bd?logo=apple&logoColor=white)](https://apps.apple.com/de/app/studium-autopilot/id6833452900)
[![Microsoft Store: Windows](https://img.shields.io/badge/Microsoft_Store-Windows-2763bd?logo=windows&logoColor=white)](https://apps.microsoft.com/detail/9N57V0SJNNWD)
[![Checks](https://github.com/studium-autopilot/app/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/studium-autopilot/app/actions/workflows/checks.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-2763bd)](LICENSE)

![Four iPhone screens of the app with demo data: Today with deadline, exam, ECTS and week; AI assistant over MCP quoting slides and GPA; Exams timeline with notifications; Degree path roadmap](docs/images/screens.png)

## What it does

- **Documents:** the student's ILIAS courses download into their own folder in exactly the ILIAS tree, where the Files
  app, GoodNotes or Explorer open them in place. New files and new versions are marked, down to the pages that changed.
- **Dates:** deadlines, exams, events and the timetable from Alma, the ILIAS calendar and the central data, with
  cancellations, room changes, notifications and widgets.
- **Study:** module catalogs with examination-regulation areas, grades, ECTS and target-grade calculation for the
  bundled programmes, plus generic support for every other programme in Tübingen.
- **Learning:** flashcards scheduled with FSRS-6 and a study plan per module that says what is due today.
- **Mail & campus:** the university mailbox (read, write, reply, forward and open attachments directly over IMAP/SMTP),
  Studierendenwerk Mensa menus, and campus offices and links.
- **Optional, only after the student's consent:** link their own AI assistant (Claude, ChatGPT and others) to their
  study over MCP, sync their devices end-to-end encrypted through our relay, or copy documents to a WebDAV server of their
  own.

No account, no ads, and no analytics or tracking in the app. Requests to our servers (update checks, and the connector and
relay once a student switches them on) run through Cloudflare, which keeps their IP address and derived country for at
least 31 days; the [privacy policy](https://studium-autopilot.github.io/datenschutz/) lists everything. Try the app without a
university login: user name `demo`, any password.

## How it works

![Public university pages run through an hourly pipeline in which an AI reviews only what changed and rules and a personal-data check vet every entry before it is published as JSON. ILIAS, Alma and university mail come straight from the student's device, without AI. The app shows today, documents, dates, exams, grades and learning. Optional, with consent: an AI assistant over MCP and end-to-end encrypted sync between devices.](docs/images/sources.png)

Public dates (semester dates, exam plans, sign-ups) are the same for everyone, so a pipeline gathers them once an hour
and publishes the checked result as public JSON in [`ecoba-daten`](https://github.com/studium-autopilot/ecoba-daten).
Everything personal (ILIAS, Alma, mail) the app fetches itself, on the student's device, with no server in between and no
AI.

Three promises shape the code:

- **Nothing on ILIAS or Alma gets lost.** Whatever a page offers either appears in the app or appears as an item linking
  to that place; an item the parser doesn't know is shown and reported, never dropped.
- **Documents live where other apps reach them.** Every file is a real file in the student's folder, opened in place.
  Before a new version replaces a file, the sync checks it for the student's changes (size, modification time, then
  content); when it finds some, their file stays and the new version goes beside it.
- **The university password goes only to the university:** into its login form and, for mail, into IMAP and SMTP
  authentication over TLS checked for the university's mail servers. It is read right before each use and never logged.
  Requests are throttled and limited to an allowlist of university hosts.

## Code

One TypeScript monorepo for every platform: React Native (Expo) on iPhone, iPad and Android, and sandboxed Electron
around the web build on Windows, with native Swift and Kotlin modules where the platform needs them (TLS mail sockets,
in-place document files, App/Key Attest, widgets). The MCP server and the end-to-end encrypted sync relay run on
Cloudflare Workers (D1, R2). [AGENTS.md](AGENTS.md) describes the layout.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium # once, for the web harness below
pnpm test                             # Vitest, all packages (`pnpm run test:cached` for Turborepo caching)
pnpm run typecheck
pnpm run lint
pnpm run format:check
node scripts/web-shot.mjs --build     # the demo app in Chromium, without a phone
```

Every change reaches `main` through a pull request: Checks must pass, CodeRabbit reviews it on request, and it lands as one
squashed commit. The rules for contributors and coding agents are in [AGENTS.md](AGENTS.md); [`docs/`](docs) holds the
runbooks for releases and the server.

## Background

Studium Autopilot started as an [Obsidian template](https://github.com/studium-autopilot/ecoba) for one programme
(B.Sc. Economics and Business Administration). The app replaces it and now serves students across the University of
Tübingen.

Not an official offer of the University of Tübingen. Alma, ILIAS and the examination office remain authoritative.
[Help](https://studium-autopilot.github.io/hilfe/) · [Privacy policy](https://studium-autopilot.github.io/datenschutz/) ·
[License](LICENSE)

## License

Copyright © 2026–2027 Philip Walter. The code is free software under the
[GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`): you may use, change and share it, and whoever
distributes it, or lets others use a changed version over a network, must offer them that version's source under the same
license.
Third-party parts keep their own licenses. Versions published before this change stay available under the MIT License.
