# Studium Autopilot: rules for agents

An Expo app (iPhone, iPad, Android) and a Windows app (`apps/desktop`, Electron around the web export) for students at the
University of Tübingen: ILIAS documents, dates, study progress, learning, the university mailbox, and opt-in links to the
student's own AI assistant, server and other devices. The repo is public: write as if recruiters read it. UI text is German;
identifiers and comments are English, and comments say why, not history.

The linters, types and tests carry every rule a machine can check, and their messages say what to do. This file holds only
what they can't: fix the code, never disable a rule or weaken a test to get green.

## Promises to students (Philip's decisions)
- **Nothing on ILIAS or Alma gets lost.** Whatever a page the app reads offers either appears in the app or as an item that
  links to that place; an item type the parser doesn't know shows that way and is reported. Never drop one silently.
- **Documents are real files** in the app's folder in the Files app, opened in place; a sync never overwrites a file the
  student changed. App storage holds only derived data (database, index, caches).
- **One app, one release train.** A feature is built once, in shared code, for every platform. A part that needs native code
  shows a fallback row on the platforms it hasn't reached, never a broken or silent screen.
- **Student data leaves the device only after that feature's consent**, only to the one host it is allowed, sealed where its
  design says so. Passwords and keys live only in the Keychain (Windows: the main process's vault) and in the one request that
  needs them, never in a log. Lock screens never show course or assignment titles, mail subjects or senders; titles of the
  student's own entries and of central dates such as exams may stand there. University access keeps its host allowlist, throttle,
  lock and pause rules. Tests in `packages/uni`, `packages/relay`, `apps/connector` and `apps/mobile` hold these; a change that
  needs one of them changed needs Philip's OK.
- No note editor, no AI inside the app. The Obsidian plugin this app replaces is a reference, not a template: build the
  simplest thing that gives students the same, and say what you left out.

## Code
- Plain functions over typed data; dependencies are small interfaces passed in (`Clock`, `Transport`, stores), no singletons.
  Results are discriminated unions, never a silent empty value.
- Packages return data and the app writes sentences: no German UI text in `packages/*`.
- One helper per concept: search before you add one. A file over the line limit holds two concepts: split by concept.
- Every bug fix gets a colocated regression test. Fixtures are invented: never real names, matriculation numbers or grades.
- Design changes load the `frontend-design:frontend-design` skill first (Philip, 12.11.).

## Before you finish
- `pnpm run check` (lint, format, typecheck, tests) passes; a red check is never "unrelated".
- A screen change is seen, not assumed: `node scripts/web-shot.mjs --build`, then the routes it touches (flags in the script's
  header), and `pnpm run journeys`.
- Native changes (config plugins, `infoPlist`, a native dependency, `apps/mobile/modules/*` native code) need a new binary: raise
  `runtimeVersion` in `apps/mobile/app.config.ts` in the same commit.

## Needs Philip, or never
- Changes reach `main` only by squash PR from a topic branch; Philip merges (or a full-send run he started).
- Before you report a PR as ready to merge, get CodeRabbit's review of it (Philip, 29.12.): it doesn't start by itself. Once
  the branch is final, comment `@coderabbitai review` on the PR, once; this needs no further OK. All PRs share one review an
  hour, so a refusal is normal and is not a review: a scheduled job of Philip's, outside this repo, asks again for each PR in
  the order they first asked. Don't ask again yourself and set no timer; the PR isn't ready until the review has run. Answer
  every finding: fix it, or reply why not. Commits that only fix its findings need no second review; any other change after
  the review does. If it refuses the PR for having too many files, say so in the report; never call an unreviewed PR reviewed.
- App Store Connect, TestFlight, Google Play, the Microsoft Store and every release need Philip's OK.
- Never merge, rebase onto or push a commit from before `3b85b575` (the private archive).
- `docs/datenschutz.md` is generated from Philip's private drafts: never edit it by hand or copy it to the website.
- Other agents may share this checkout: work in your own worktree, or commit only your own hunks through a temporary index.
- A fact strangers read about the app changes (programmes, platforms, links): `docs/public-texts.md` lists every place.
- A report Philip forwards usually comes from another student: reason from the code and public data, not his account.
