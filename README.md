# Studium Autopilot

**The study app for economics and business students at the University of Tübingen.** One university login brings course
files from ILIAS, deadlines, exams and the timetable, grades and ECTS, flashcards and university mail into one place, on
iPhone, iPad, Mac and Windows, for every Wirtschaftswissenschaft programme (Bachelor, Master, Lehramt, Nebenfach).

[![App Store: iPhone, iPad, Mac](https://img.shields.io/badge/App_Store-iPhone_·_iPad_·_Mac-2763bd?logo=apple&logoColor=white)](https://apps.apple.com/de/app/studium-autopilot/id6833452900)
[![Microsoft Store: Windows](https://img.shields.io/badge/Microsoft_Store-Windows-2763bd?logo=windows&logoColor=white)](https://apps.microsoft.com/detail/9N57V0SJNNWD)
[![Checks](https://github.com/studium-autopilot/app/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/studium-autopilot/app/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-2763bd)](LICENSE)

![Four screens of the app with demo data: Today with the next deadline, exam, ECTS and grade; new slides in their module's folder; countdown to the exam; today's flashcards](docs/images/screens.png)

## What it does

- **Documents:** the student's ILIAS courses download into their own folder in exactly the ILIAS tree, where the Files
  app, GoodNotes or Explorer open them in place. New files and new versions are marked, down to the pages that changed.
- **Dates:** deadlines, exams, events and the timetable from Alma, the ILIAS calendar and the central data, with
  cancellations, room changes, notifications and widgets.
- **Study:** one catalogue per programme with modules, grades, ECTS and the areas of the examination regulations.
- **Learning:** flashcards scheduled with FSRS-6 and a study plan per module that says what is due today.
- **Mail:** the university mailbox: read, write, reply, forward and open attachments.
- **Optional, only after the student's consent:** link their own AI assistant (Claude, ChatGPT and others) to their
  study over MCP, sync their devices end-to-end encrypted through our relay, or copy documents to a WebDAV server of their
  own.

No account, no ads, and no analytics or tracking in the app. Requests to our servers (update checks, and the connector and
relay once a student switches them on) run through Cloudflare, which keeps their IP address and derived country for at
least 31 days; the [privacy policy](https://studium-autopilot.github.io/datenschutz/) lists everything. Try the app without a
university login: user name `demo`, any password.

## How it works

![Public university pages run through an hourly pipeline in which an AI reviews only what changed and rules and a personal-data check vet every entry before it is published as open JSON. ILIAS, Alma and university mail come straight from the student's device, without AI. The app shows today, documents, dates, exams, grades and learning. Optional, with consent: an AI assistant over MCP and end-to-end encrypted sync between devices.](docs/images/sources.png)

Public dates (semester dates, exam plans, sign-ups) are the same for everyone, so a pipeline gathers them once an hour
and publishes the checked result as open JSON in [`ecoba-daten`](https://github.com/studium-autopilot/ecoba-daten).
Everything personal (ILIAS, Alma, mail) the app fetches itself, on the student's device, with no server in between and no
AI.

Three promises shape the code:

- **Nothing on ILIAS or Alma gets lost.** Whatever a page offers either appears in the app or appears as an item linking
  to that place; an item the parser doesn't know is shown and reported, never dropped.
- **Documents live where other apps reach them.** Every file is a real file in the student's folder, opened in place, and
  a sync never overwrites a file the student changed.
- **The university password goes only to the university:** into its login form and, for mail, into IMAP and SMTP
  authentication over TLS checked for the university's mail servers. It is read right before each use and never logged.
  Requests are throttled and limited to an allowlist of university hosts.

## Code

One TypeScript codebase for every platform: React Native (Expo) on iPhone, iPad and Android, and Electron around the web
build on Windows, with native modules in Swift and Kotlin where the platform needs them.

| Path | What |
|---|---|
| `apps/mobile` | The app: screens, local SQLite storage, native modules |
| `apps/desktop` | The Windows app: Electron, with university access, storage and secrets in the main process behind a narrow bridge |
| `apps/connector` | The MCP server for students' AI assistants and the sync relay, on Cloudflare Workers (D1, R2) |
| `packages/core` | Pure logic: time, semester, timetable, study catalogue, flashcards, study plan |
| `packages/uni` | University access: login, ILIAS, Alma, calendars, document sync, IMAP and SMTP |
| `packages/relay` | End-to-end encrypted sync: keys, file formats and the server side |
| `packages/demo` | Invented data and a fixture transport for tests, screenshots and the demo mode |
| `selfhost` | A WebDAV setup and a small Python MCP server for students who mirror documents to their own server |

```sh
npm ci
npx playwright install chromium     # once, for the web harness below
npm test            # Vitest, all packages
npm run typecheck
npm run lint
node scripts/web-shot.mjs --build   # the demo app in Chromium, without a phone
```

Every change reaches `main` through a pull request: Checks must pass, CodeRabbit reviews it, and it lands as one squashed
commit. The rules for contributors and coding agents are in [AGENTS.md](AGENTS.md), the design of each area in
[`docs/`](docs).

## Background

Studium Autopilot started as an [Obsidian template](https://github.com/studium-autopilot/ecoba) for one programme. The app
replaces it and serves every Wirtschaftswissenschaft programme in Tübingen.

Not an official offer of the University of Tübingen. Alma, ILIAS and the examination office remain authoritative.
[Help](https://studium-autopilot.github.io/hilfe/) · [Privacy policy](https://studium-autopilot.github.io/datenschutz/) ·
[MIT License](LICENSE)
