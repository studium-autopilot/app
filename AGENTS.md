# Studium Autopilot app: rules for every agent

An Expo (React Native) app for iPhone and iPad for students of the Wirtschaftswissenschaft programmes (Bachelor, Master,
Lehramt, Nebenfach) at the University of Tübingen. It replaces the Obsidian template `studium-autopilot/ecoba`, which served
B.Sc. Economics and Business Administration only. The repo is public (`studium-autopilot/app`); write everything as if
recruiters read it.

## What the app does (v1)
1. **Documents:** sign in with the university login, find the student's ILIAS courses, download files into the Files app in
   **exactly the ILIAS folder tree** (one top folder per module, then the course's own folders, sessions and groups; files named
   `<Code> <ILIAS title>`), share to GoodNotes, "new" and "new version, pages 5–7 changed".
2. **Dates:** deadlines, exams, events and the timetable from the central data (`ecoba-daten` v1 JSON), the ILIAS calendar and
   the Alma timetable (ICS), with local notifications and widgets.
3. **Study:** one catalog per programme: modules, status, grades, ECTS, the regulations' areas, Orientierungsprüfung.
4. **Learning:** flashcards with FSRS-6 (plain-text card form plus import), study plan per module with "Heute".
5. **Postfach** (Philip, 11.11.): the university mailbox: list, read, open attachments in the system preview and share sheet,
   write, reply and forward. It loads when opened; no background fetching, no mail notifications.
6. **KI-Assistenten** (Philip, 23.11.): with the student's consent, the app links their own AI assistant (Claude, ChatGPT, …) to
   a read-only snapshot of their study on our connector (`docs/connector.md` › The app side).
7. **Eigener Server** (Philip, 28.11.): with the student's consent, the app copies the ILIAS documents it downloaded to a WebDAV
   server the student owns, where an MCP server of theirs (`selfhost/`) hands them to their AI agent (`docs/mirror.md`).
8. **Abgleich über unseren Server** (Philip, 01.12.): with the student's consent on each device, the student's devices of any
   kind (iPhone, iPad, the Windows app) exchange the same sync files as through iCloud through our server, sealed end to end
   under a key only their devices hold (`docs/sync.md`, `docs/relay.md`).

No note editor (plain text fields are fine), no AI in the app itself.

**One app, one release train** (Philip, 07.12.): a feature is built once, in shared code, for every platform (iPhone and iPad,
Android, the Windows app in `apps/desktop`), and a release ships one commit of `main` to all of them together. Only a part that
needs native code may reach one platform later, and until then the others show a fallback (a row saying it isn't there yet,
never a broken or silent screen). No long-lived platform branch: platform work lands on `main` unit by unit. The web export is
the Windows app's page and the test harness, not a product of its own. A release is `scripts/release.sh train <commit>`, and
`release.sh status` says what every channel runs: `docs/release.md`.

## Layout
```
apps/mobile        Expo app (expo-router; Release builds only, never Expo Go): `src/ui/` formal component library (tokens, text,
                   primitives, rows, chrome, charts; `docs/components.md`), `src/runtime/` routing & launch, `src/platform/` device
                   I/O, screens, storage (expo-sqlite), native bits
apps/desktop       the Windows app: Electron around the web export; university, SQLite, secrets and the student's folder in the
                   main process, behind a narrow preload bridge (docs/desktop.md)
eslint-plugin-studium  local ESLint rules enforcing design tokens and component library look ownership (tested in Vitest)
packages/core      pure logic: time, text, catalog, semester, plan, events, timetable, central data, learning, study plan
packages/uni       university access: transport, HTML parsing, login, ILIAS, Alma, ICS, document sync, mail (IMAP, SMTP)
packages/demo      fixture transport and invented data: used by tests, screenshots and the App Review demo mode
packages/relay     the sync relay, one code for every device kind and the server: keys and file formats, a device's steps over
                   HTTP, and the server the connector's Worker mounts (docs/relay.md)
docs/              glossary.md, one short spec per area: only what the code can't say (convention 14)
selfhost/          the student's side of the mirror: WebDAV setup and a stdlib-only Python MCP server over the copies (README)
scripts/           dev tools: the web harness on the PC (web-shot.mjs), the Mac loop (build, simulator, screenshots, device
                   install; also on a GitHub macOS runner, .github/workflows/sim-shots.yml), releases and updates, the licence
                   list
```
The plugin's checkout is `../../Obsidian/Studium Autopilot EcoBA/` (called `EcoBA/` here). The review that decided what to keep
from the plugin: `EcoBA/_privat/Review before reuse 2026-11-08.md`. The plan: `EcoBA/_privat/Plan App Store.md`. The plugin
source for reference: `EcoBA/Studium Autopilot/System/Skripte/`. Never copy its bugs (review §2) or its vault plumbing.

**Nothing on ILIAS or Alma gets lost** (Philip, 09.11.). Students must never have to double-check ILIAS or Alma because the app
showed only part of a page. Everything a page the app reads offers a student either appears in the app, or, where the app
doesn't model it, appears as an item with a link to that place in ILIAS or Alma. Never drop an item silently. An item type the
parser doesn't know is shown that way too and reported (canary, refresh log).

**Documents live where other apps reach them** (Philip, 09.11.). Every file a student sees is a real file in the app's folder in
the Files app, opened in place: never a copy only the app can see. Preview, GoodNotes, Files, sharing and other devices work on
that same file, and it stays up to date. Changes made in other apps are kept: a sync never overwrites a file the student changed.
App-private storage holds only derived data (database, search index, caches), never the only copy of a document.

**The plugin is a reference, not a template.** This rewrite exists to make the code simpler and better without losing anything
students rely on. Don't port the plugin's logic, options or edge-case handling blindly. Find out what a feature gives students,
build the simplest thing that delivers it, and say what you left out and why that is no regression.

**A report Philip forwards** ("user has this issue", a photo) usually comes from another student, with other courses and
data. Reason from the published code and public data, not from Philip's own vaults, account or devices.

## Conventions
1. **One concept per file, at most 300 lines** (blank lines and comments don't count). A file over it holds more than one
   concept: split it by concept, never at the line. Each package exports a deliberate public API from `src/index.ts`; nothing
   is exported only for tests (test internals through their own module).
2. **Plain functions over typed data.** No context objects, no singletons. Dependencies are small required interfaces passed in:
   `Clock`, `Transport`, stores, file system, native helpers (sha256, PDF page text).
3. **Results are discriminated unions**, never a silent empty value: a parser that doesn't recognise a page says so.
4. **Packages return data, the app writes sentences.** No German UI text in `packages/*`; enums and numbers only.
5. **Time:** everything is Europe/Berlin wall time via `core/time` (`IsoDate` strings, minutes after midnight). Never `new Date()`
   for "today", never `Intl` or `toLocale*` in packages, never `Date` parsing of `YYYY-MM-DD`.
6. **One helper per concept** (`core/time`, `core/text`, `core/hash`, `core/moduleCode`). Search before you add a helper.
7. **Packages are pure TypeScript:** no Node APIs, no React Native imports, nothing that doesn't run on Hermes. Only the app
   touches native modules.
8. **Identifiers in English**, UI text in German (`docs/glossary.md` maps the domain terms). Comments explain why, not history.
9. **Tests:** Vitest, colocated `*.test.ts`. New logic gets tests; every bug fix gets a regression test. Fixtures are invented or
   anonymised; never real names, matriculation numbers, grades or course passwords.
10. **Safety rules for university access** (keep them): host allowlist per service (request and final URL), password only in the
    login form POST (IdP or Alma) and read right before it, never auto-consent, throttle ILIAS ≤4 parallel requests and ≥250 ms
    apart and Alma 1 request per 2 s, lock after a rejected password, 24 h pause after an unclear login result, never show course
    or assignment titles, mail subjects or senders on the lock screen.
    **Mail** (Philip, 11.11., as Apple Mail, Thunderbird and Outlook do): the password goes only to `mailserv.uni-tuebingen.de:993`
    (IMAP, TLS from the first byte) and `smtpserv.uni-tuebingen.de:587` (SMTP, STARTTLS before any AUTH), in `AUTHENTICATE PLAIN` /
    `AUTH PLAIN` on a connection whose certificate the system checked for that host, read right before that command, never on
    an unencrypted connection, never logged. Only credentials ILIAS accepted; the same lock and pause rules as the uni login.
    The native module `modules/mail-socket` connects to those two servers and nowhere else. Mail content stays on the device.
    **AI connector** (`docs/connector.md`): nothing leaves the device before the student agreed to the consent sheet; the app talks
    only to `https://mcp.studium-autopilot.de/v1/` (no cookies, no redirect followed), the snapshot only sealed with K, K and U only
    in the Keychain and in those requests, never in a log, the snapshot or the device values; the snapshot never carries mail,
    notes, card text, document contents, the uni login or the matriculation number. The documents' text goes only in the text
    pack (`services/connector/documentText.ts`), sealed with K, from consent 5 on, and only the page text of downloaded ILIAS PDFs
    (never the files, the student's own files, mail or notes). A document's file itself goes only through `/v1/files`
    (`get_document`, from consent 7 on): only downloaded ILIAS files (≤ 5 MB, never the student's own files, mail or notes), sealed
    under K, and only for a request of a confirmed connection; the wake-up carries only the request's id and who asks (the
    assistant's kind and host), never a title, document, course or page, and no answer gives an ILIAS link in the file's place.
    **Mirror** (`docs/mirror.md`): off by default; nothing leaves before the student switched it on after the consent (what goes,
    where, readable on their server). Only to the address they entered (`https://` only, the system's certificate check, no
    redirect followed, no cookies, an answer from another address counts as none) and only below its `studium-autopilot/`:
    `blobs/<sha256>`, `manifest.json`, the check's probe file. The password only in the Keychain and in those requests' Basic
    header, read right before each, never in a log, the snapshot or the device values. Only downloaded ILIAS files (≤ 50 MB, no
    videos) and the manifest; never mail, the uni login, cookies, the database, the search index or the student's own files. No
    push while signed out or in demo mode; a push never fails a refresh.
    **Sync relay** (`docs/relay.md`, `docs/sync.md` › The relay's switch): off by default; nothing leaves a device before the
    student agreed to the consent on that device. Only to `https://mcp.studium-autopilot.de/v1/sync/` and the relay's routes (the
    certificate checked, no cookies, no redirect followed, an answer from another address counts as none, a time limit on
    every request); a refusal is obeyed for its scope until its `retry-after`, across launches too. Only the sync files, the
    device's label and a join's blob, each sealed on the device under keys derived from the space's key S, file names hidden. S
    and the device token T only in the Keychain (`relay.space`) or, in the Windows app, the main process's vault (`safeStorage`):
    no channel takes or returns them and the page's secret calls refuse every `relay.*` name; never in a log, a sync file, the
    snapshot or the device values. T goes only into the request that makes its slot (the server keeps its hash) and the
    `Authorization` header, S into no request; a space an earlier install left is deleted on the server, never reused. The
    server never gets S, a join code or plaintext. Never documents, mail, the uni login, cookies, the database or the search
    index; nothing in demo mode. A space is created only through a gate of `packages/relay/src/server/gate/`; R2 is written only
    after D1 claimed it; the relay's routes never refuse or slow the connector's. Off on the last device and "Vom Server
    löschen" delete everything on the server.
11. **Design work loads the `frontend-design:frontend-design` skill first** (Philip, 12.11.: "Always use frontend design skill
    when editing the frontend design of the app"). That covers any change to how a screen looks: layout, colour, type, charts.
    A reviewer of screens loads it too. `docs/design.md` holds the app's current design rules; `docs/components.md` holds the
    component library contract (exports in `apps/mobile/src/ui/` own their look — pick variants/props, never restyle from screens).
12. **Counted nouns and lines with " · "** go through `apps/mobile/src/ui/text/format.ts` (exported from `ui` / `ui/text`):
    `count(n, "Termin", "Termine")` (`plural` for the word alone), `joinParts(...parts)` for parts between " · " (`partRuns([...])`
    where parts have their own style). Hand-built ones said "1 Termine" and left "Üben · " dangling.
13. **Corners** come from `apps/mobile/src/ui/tokens/radius.ts` (`RADIUS`, `SYSTEM_RADIUS`), and a rounded shape inside another
    follows its curve: `concentric(outer, inset)`, or `enclosing(inner, gap)` for a frame round a shape (Philip, 18.11.: the ≡
    menu's highlight looked pinched in the popover's corner). `docs/design.md` › Corners. Enforced by `studium/radius-token`.
14. **Docs say only what the code can't** (Philip, 01.12.): every doc (`docs/`, the READMEs, `.claude/skills/verify-app/`) keeps
    the rules and promises (what must never happen, to which data, what a student is promised), why a non-obvious choice was made
    (and what was rejected, briefly), and how to run, deploy and operate (commands, order, rollback, what needs Philip's OK). Cut
    what restates code (endpoint tables, file lists, types field by field, a function retold step by step) and every status or
    history line ("live since", "not yet", "phase 3 must check", past deploys, "until 23.11. it was…"): live state is read from the
    live system (machine facts: the fleet repo), open work goes to the private roadmap. A dated attribution of a rule or reason,
    "(Philip, 11.11.)", is provenance and stays. A stale "not yet" misled two agents eight days after it went live.

## Rules and what enforces them
Prefer architectural, type, lint, or focused test enforcement over prose alone; keep checks lean and fast.

| Rule | Enforced by |
|---|---|
| 1 One concept per file, ≤ 300 lines; deliberate package APIs | `oxlint` `max-lines` (300, blank/comment lines excluded) across JS/TS; conceptual splits, native files, and `src/index.ts` APIs: review |
| 2–4, 6, 8, 11–14 Architecture, naming, design, format/radius tokens, docs | `oxlint` (`scripts/oxlint-guardrails.mjs`) bans `Date.now` in packages; `eslint-plugin-studium` enforces `radius-token`, `icon-size`, `no-raw-colors`, and `no-ui-restyle`; types enforce discriminated unions; rest: review |
| Component library boundaries & raw RN controls (`docs/components.md`) | `oxlint` `no-restricted-imports` enforces curated `src/ui` entrypoints, unidirectional `src/ui/` isolation (and pure `tokens/` & `text/` layers), and bans raw RN controls/text outside `src/ui/`; `eslint-plugin-studium` rules unit-tested in Vitest |
| 5 & 7 Time via `core/time`; pure Hermes-safe packages | `oxlint` (`oxlint.config.mjs` + `scripts/oxlint-guardrails.mjs`) in `packages/*/src` bans `Date`, `Intl`, `toLocale*`, `localeCompare`, Node/RN/Expo imports, `Buffer`, `process`, and WebCrypto/encoding globals in `packages/relay/src` (`scripts/lint-guardrails.test.mjs`); CI iOS Hermes bundle |
| 9 Colocated tests & invented fixtures | `pnpm test` in CI; invented/anonymised fixtures and regression coverage: review |
| 10 University, mail, lock-screen, connector, mirror & relay safety | Unit tests in `packages/uni`, `apps/mobile`, `apps/desktop/src/main`, `apps/connector`, `packages/relay`; `selfhost/mcp` Python tests & Android `mail-socket` JVM tests in CI (path-gated); native Android instrumented tests (`:mail-socket`, `:document-files`) & emulator checks by hand |
| Android encrypted-only backup, device-only secrets & restore recovery | `apps/mobile/backupRules.test.ts`, `data/expoDb.test.ts`, `native/expoSecrets.test.ts`, `state/appStore.restoreFolder.test.ts`; emulator `bmgr` check by hand |
| Cross-platform dialogs & Material icon coverage | `oxlint` bans `ActionSheetIOS` imports and `Alert.prompt` outside `ui/chrome/actionSheet.ts` & `ui/chrome/prompt.ts`; `web-shims/expo-symbols.test.mjs` verifies every SF Symbol has web & Android glyphs |
| Synced writes in `SyncedTx` transactions; multi-device & relay parity | TypeScript `SyncedTx` parameter type + `oxlint` `no-restricted-imports` (`testing/`, `mergeWrite`); `packages/relay` crypto goldens + `selfCheck.ts` on device start; `apps/mobile/src/services/sync` & `apps/connector` workerd/D1/R2/brake tests |
| Production connector proven in workerd | `apps/connector/src/workerdSmoke.test.ts` (bundled Worker offline in Miniflare workerd, every MCP & relay route and cron) |
| End-to-end screen journeys (demo & flows) | `scripts/journey-plan.test.mjs` in `pnpm test`; Playwright `web-journeys.mjs` in CI (path-gated: `--smoke` on PRs, full suite on `main`) |
| Windows main-process sandbox, launch lock & Store packaging | `apps/desktop/src/main/**` security/launch/mail/relay/file tests; `dist-store.mjs` + `storeCheck.mjs` identity/fuses/tiles checks; `pnpm --filter @studium-autopilot/desktop run smoke` in CI (`desktop-smoke`, path-gated) & `install-check` by hand |
| Release train, signing, licences & clean release bundles | `scripts/release.sh` gates (`testflight-check.mjs`, `build-order.mjs`, `frozen-runtime.mjs`, `build-record.mjs`, `update-check.mjs`, `android-release.mjs`) + `scripts/*.test.mjs`; CI checks bundles, licences & no debug tools (path-gated) |
| Formatting & editor standards | `oxfmt` (`.oxfmtrc.jsonc`), `.editorconfig`, and `pnpm run format:check` in CI |
| Git history, commit identity, dependencies & PRs | GitHub ruleset on `main` (squash-only PR + green Checks); CI "Commit identity" & "One history" (`3b85b575`) + `scripts/check-deps.mjs` before test/typecheck; Philip's OK & privacy-policy publish: review |

## Commands
```
pnpm test             # Vitest, all packages (`pnpm run test:cached` for Turborepo per-workspace caching)
pnpm run typecheck    # Turborepo parallel incremental tsc across packages, mobile, uni tools, and desktop
pnpm run lint         # Turborepo + oxlint (standard rules + scripts/oxlint-guardrails.mjs & eslint-plugin-studium)
pnpm run format:check # oxfmt check (`pnpm run format` writes)
```
`pnpm test` and `pnpm run typecheck` first verify `node_modules` matches `pnpm-lock.yaml` (`scripts/check-deps.mjs`); run
`pnpm install --frozen-lockfile` if stale. Locally, all four must pass as they do in CI: a red check is never "unrelated". On the maintainer's
machines the full suite normally runs on a separate build server.
Screens without the Mac: `node scripts/web-shot.mjs --build` (demo app in Chromium; proves content and flows, not native
look; `scripts/README.md` › Web harness). App and Mac: see `scripts/README.md`.
To prove a change to screens or behaviour, follow skill `verify-app` (`.claude/skills/verify-app/SKILL.md`).
A change to what the connector shows an assistant (instructions, tool or field descriptions, errors and hints, result shapes,
how arguments are read) runs the eval with real models, `pnpm --filter @studium-autopilot/connector-worker run eval` (`apps/connector/evals/README.md`):
a case that fails before the change, its baseline on Haiku and Sonnet, and the numbers in the commit.

## Native code and updates
Installed apps get JavaScript changes as signed over-the-air updates from our own host (`scripts/release.sh update`,
`docs/device-setup.md`). Native code needs a new binary: plugins or `infoPlist` in `app.config.ts`, a native dependency, anything
in `modules/*/ios`. Raise `runtimeVersion` in `app.config.ts` in the same commit, and batch such changes into planned builds.
A package the build already links (a dependency of `expo`, such as `expo-font`) can become a direct dependency without a new
binary only at the version the lock has: write it into `package.json` by hand. `pnpm add <pkg>@~x.y.z` takes the newest
patch, and that changes the fingerprint. Check with the fingerprint command of `scripts/release.sh` before committing.

## Git
- Commits as `Philip Walter <342926485+pdotwalt@users.noreply.github.com>`, SSH-signed (configured in this repo). One topic per
  commit; the subject says what changes for users or in the code.
- **Every change reaches `main` through a pull request** (Philip, 10.12.). `origin` is the public `studium-autopilot/app`.
  1. A branch per topic from `origin/main`, pushed to `origin`. Open the PR when the change is proven: its title says what
     changes for users or in the code (it becomes the commit's subject on `main`), its body how it was proven (the commands and
     their last lines, as a commit message would). A draft PR is fine for CI on work in progress.
  2. CodeRabbit reviews every PR by itself (`.coderabbit.yaml`; it reads this file). Answer each of its comments: fix it in the
     branch, or reply why not. A finding is checked like any review's, against the code, before it is fixed or declined.
  3. Merge only by squash (the repo allows nothing else; GitHub signs the commit). Philip merges, or an agent in a full-send run
     he started (skill `orchestrator`); no other agent merges. The ruleset on `main` refuses a direct push, a force-push and a
     PR whose Checks failed.
- **The public history starts at the first public commit `3b85b575`** (Philip, 10.12.). Everything before it is the private,
  read-only `pdotwalt/studium-autopilot-app`, the remote `archive` in Philip's checkout. Read old history there
  (`git log archive/main -- <path>`, `git blame archive/main -- <path>`); never merge, rebase onto or push a commit of it. A branch
  from before the cutover moves over by replaying its own commits:
  `git rebase --onto origin/main $(git merge-base <branch> archive/main) <branch>`. A pre-push hook in Philip's checkout refuses a
  push to `origin` that carries a commit outside the public history, and Checks' step "One history" fails such a PR.
- App Store Connect, TestFlight and every release need Philip's OK.
- Runs of `.github/workflows/sim-shots.yml` need no OK (Philip, 22.11.). The repo is public, so standard GitHub-hosted runners,
  macOS too, cost no Actions minutes.
- Other threads may work in this checkout at the same time and leave changes staged. Commit only your own paths and hunks
  through a temporary index (`GIT_INDEX_FILE=$(mktemp)`, `git read-tree HEAD`, `git add`/`git apply --cached` your own),
  never stage in the shared index, and build a shared file's patch from `git show HEAD:<file>` plus your own edit, not from
  the working file: on 09.11. both ways put another thread's lines into a commit or took them out of HEAD. Check
  `git show --stat HEAD` afterwards. Better still, work in a worktree of your own.
- `docs/datenschutz.md` is the repo copy of the privacy policy. It is Datenschutz-Generator.de output (free version, its credit
  line stays) plus the app section; rebuild it with the build script that `LIESMICH.md`'s latest Stand in
  `EcoBA/_privat/App rework/datenschutz-generator/` names (`assemble.py` on the current drafts), never from the approved
  `datenschutz.html` alone, which drops the drafts, and never edit the generator text by hand. It may carry drafts Philip hasn't
  approved (that folder's `LIESMICH.md` › Welche Fassung online geht), so never copy it to the website: the public repo
  `studium-autopilot/studium-autopilot.github.io` (`datenschutz.md`, https://studium-autopilot.github.io/datenschutz/, linked from
  Einstellungen) gets only the `datenschutz.html` that `assemble.py` builds from the approved `app-section.html`, and pushing there
  is public and needs Philip's OK.
