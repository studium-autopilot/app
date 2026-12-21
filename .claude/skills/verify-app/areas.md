# App areas, routes and native checks

Screen rules and promises live in [`docs/screens.md`](../../../docs/screens.md), domain terms in [`docs/glossary.md`](../../../docs/glossary.md), and harness details in [`scripts/README.md`](../../../scripts/README.md).

## Area map

| Area | Routes | Key source dirs | Harness notes & gotchas |
|---|---|---|---|
| Navigation | ≡ (`Seiten`) on every page | `src/screens/shell/`, `src/runtime/pages.ts`, `navigation.tsx` | Use `--tap-exact` in ≡ (`Studium` matches module names). `app/_layout.tsx` or `src/state/`/`src/data/`/`src/screens/model/` touches all areas. |
| Einrichtung | `/einrichtung` (web `--no-demo`) | `src/screens/onboarding/` | Tap `--tap-exact Verbinden` (otherwise hits heading). `demo` login only works with no stored credentials/data. Once finished, unreachable in same run. |
| Heute | `/`, `/aenderungen`, `/sitzung`, `/gruppe` | `src/screens/today/`, `src/screens/shared/` | Pass `--date` & `--time` (greeting windows, exam season `2027-02-08`, `--demo edge` for notice/7 changes). iPad landscape is primary (two columns ≥1150 pt, 5 tiles ≥1000 pt). |
| Termine, Prüfungen, Anmeldungen | `/termine`, `/termine/<id>`, `/pruefungen`, `/anmeldungen`, `/termin-neu` | `src/screens/dates/`, `src/ui/charts/MonthGrid.tsx`, `WindowTimeline.tsx`, `ExamSeasonTimeline.tsx` | Keep weekday in day taps (`Mi 18., 2`). Ticked deadlines leave the month grid. Passed modules (B110, E101, S110) show no exams. |
| Unterlagen | `/unterlagen/neu`, `/unterlagen/<folderId>`, `/unterlagen/eigene/<code>`, `/studium/<code>` | `src/screens/documents/`, `modules/document-files/` | Tap `"Sitzung 6 ·"` (not `"Sitzung 6"` which hits file). Web has no PDF page text ("S. n–m", PDF search hits) and no "Alle teilen". Own files: `--files` before tap. |
| Studium | `/studium`, `/studium/<code>`, `/studium/musterplan`, `/studium/suche`, `/modulstatus`, `/zielnote` | `src/screens/study/` | Tap `--tap-exact Mehr` for module ⋯ menu, `--field ECTS` for ECTS input, `"Studienfachberatung Wirtschaftswissenschaft"` on `/studium`. |
| Lernplan, Karteikarten | `/lernplan`, `/lernplan/<code>`, `/lernplan/wochen`, `/kapitel`, `/karteikarten`, `/karteikarten/<id>`, `/karte`, `/lernsitzung`, `/import`, `/ki-stapel` | `src/screens/learning/`, `packages/core/src/learning/`, `studyPlan/` | Chapter ticks need `--role checkbox --tap Abhaken` (plain tap opens chapter sheet). Avoid tapping across word joiners (`"Unterkapitel 3"`). Chart drag is manual. |
| Postfach | `/postfach`, `/postfach/<uid>`, `/mail-neu`, `/debug-mail` (Mac) | `src/screens/mail/`, `src/services/mail.ts`, `modules/mail-socket/` | Pass `--time` (today's mail timestamps clamp to ≤10 min before now). Use `--role button` for `"Merkblatt"` (also in body). `--mail empty\|fails\|edge` for scenarios. |
| Kontakte & Orte | `/kontakte` | `src/screens/campus/`, `packages/core/src/campus/` | Always pass `--time` (opening hours follow Berlin time). iPad shows cards, iPhone rows. Switch programme via `/studiengang` first for Master/Lehramt/Nebenfach. |
| Mensa | `/mensa` | `src/screens/campus/`, `src/services/mensa.ts` | Always pass `--time` (lines change at 11:30, 14:00, weekends). Tap the canteen name or `⇅`, not `"Mensa"` (hits page title). |
| Einstellungen | `/einstellungen`, `/einstellungen/<thema>`, `/vorname`, `/zielnote`, `/uni-login`, `/studiengang`, `/urlaubssemester`, `/quellen`, `/lizenzen`, `/aktualisierungen`, `/wunsch`, `/ki-bestaetigen`, `/eigener-server`, `/abgleich` | `src/screens/settings/`, `src/services/connector/`, `mirror/`, `sync/`, `relay/` | Tap `"demo Verbunden"` / `"Uni-Login Eintragen"` on `/einstellungen/uni-login` (`"Uni-Login"` hits heading). Groups: tap `"<Name>, Website"` to expand, `"<Name> folgen"` to toggle. Sheets opened via `--route` close onto Heute. |
| Notifications | `/einstellungen/mitteilungen` (rows only) | `src/services/notification*.ts`, `changes.ts`, `backgroundTask.ts`, `src/native/expoNotifier*` | Logic proven by unit tests (`notificationPlan`, `dateChanges`, `changes`). Web notifier is a stub (`--notifications granted` tests UI toggles only). |
| Widgets | `/debug-widgets?part=widgets\|week\|lock` | `apps/mobile/widgets/`, `src/debug/WidgetPreviewScreen.tsx`, `modules/widget-preview/` | Web draws layouts with stand-ins (text & placement); SwiftUI sizing & SF Pro require Mac. Layouts use `"widget"` directive (no module imports/constants) and must stay backward-compatible with older stored props. |

Platform overlays:
- **Windows desktop (`--desktop`):** tests `desktopPlatform.web.ts` and `DialogHost` differences (eduVPN Windows link, desktop sync note, no mobile-only actions). Full app smoke: `npm run smoke -w apps/desktop`.
- **Network scenarios:** `--network outside` (eduVPN notices), `--network offline`, `--network slow`.

## Native checks (Mac & Android)

### Mac simulator (`scripts/mac-sim-run.sh` or `sim-shots.yml`)
- **Widgets:** `--routes "widgets=/debug-widgets?part=widgets,week=/debug-widgets?part=week,lock=/debug-widgets?part=lock"` on `iPhone 18 Pro` (and `iPhone SE (3rd generation)` for tight lock-screen sizes). Confirm `writeWidgetSnapshot: written`, no cut text or `…`, and no course/assignment titles on lock widgets.
- **Mail sockets:** `--devices "iPhone 18 Pro" --routes "mailcheck=/debug-mail"` — must show IMAP/SMTP status, `STARTTLS true`, unknown/closed socket refusals, and `done` (no `WRONG` or `failed`).
- **Look & typography:** dark mode (`--appearance dark`), Obsidian palette (`--set 'colourSet="obsidian"'`), native sheets/pickers, `UIRefreshControl`, safe areas.

### Android emulator (by hand)
Build a debug-routable release APK (`EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform android --clean`, then `./gradlew assembleRelease`; launch demo via `studiumautopilot://sa-debug?demo=1` or route via `studiumautopilot://sa-debug?route=<route>`):
- **Document folder & SAF (`:document-files:connectedAndroidTest`):** tap a PDF → `dumpsys activity activities` shows `ACTION_VIEW` with the file's own `content://com.android.externalstorage.documents/tree/…` URI and read+write grant; multi-file share → `ACTION_SEND_MULTIPLE` read-only grant; unknown file type → toast and no viewer launch; "Datei hinzufügen" → file copied into picked folder with no leftover in app cache; PDF text on API 35+ (system PDF) and API 30 (bundled PDFium).
- **Postfach attachments:** tap attachment → `ACTION_VIEW` read-only URI under `*.documentfiles.attachments/postfach/<id>/…`; temp file removed on Back and on restart after `am force-stop`.
- **Auto Backup & restore:** on a debuggable build, configure `bmgr enable true`, `bmgr transport com.android.localtransport/.LocalTransport`, `settings put secure backup_local_transport_parameters is_encrypted=true`, launch app once, run `bmgr backupnow io.github.pdotwalt.studiumautopilot` → tar contains only `_manifest`, `studium-autopilot.db` and `-wal` (no `SecureStore` / `shared_prefs` / `no_backup`). After restore/reinstall: new `deviceId` on first launch, folder re-picked before sync, no documents dropped. Reset `bmgr` and `settings` afterwards.
- **Notification lock-screen privacy & background refresh:** `aapt2 dump permissions <apk>` has no `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM`. With PIN set (`locksettings set-pin 1234`), post a due reminder → `dumpsys notification --noredact` shows `vis=SECRET` with no `publicVersion`, nothing visible on locked screen under both `lock_screen_allow_private_notifications` `1` and `0`. Background task: `dumpsys jobscheduler` lists one `androidx.work.systemjobscheduler` job (60 min, network required); force-run with process dead (`cmd jobscheduler run -f …`) succeeds within budget.
