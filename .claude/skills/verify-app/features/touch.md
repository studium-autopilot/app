# Which features a diff touches

Look up every changed path (grep this file for its name and for each parent directory). Paths from the repo root; a bare
name after a full path is its sibling. A path in several rows touches every feature named; a path in no row: re-shoot every
mapped feature. The area names are those of the [index](./README.md#features). `scripts/check-feature-map.mjs` checks that
every path in the first column exists.

| Source path | Features to re-shoot |
|---|---|
| `apps/mobile/app/(seiten)/index.tsx`, `apps/mobile/app/(seiten)/aenderungen.tsx` | Heute |
| `apps/mobile/app/sitzung.tsx`, `apps/mobile/app/gruppe.tsx` | Heute; Studium (module page opens `/sitzung`) |
| `apps/mobile/app/(seiten)/unterlagen/` | Unterlagen; Heute (its row opens `/unterlagen/neu`) |
| `apps/mobile/app/debug-widgets.tsx` | Widgets |
| `apps/mobile/app/debug-mail.tsx`, `apps/mobile/src/debug/MailCheckScreen.tsx` | Postfach, Mac only: `postfach-mail-check`, `--routes /debug-mail` (web shows "no MailSocket module in this binary") |
| other `apps/mobile/app/**/<route>.tsx` | the area of that route (table above) |
| `apps/mobile/app/_layout.tsx`, `apps/mobile/app/(seiten)/_layout.tsx` | all |
| `apps/mobile/app/+native-intent.tsx` | Navigation: links from outside the app, which no harness runs through this file (`-saRoute` and web's `saRoute` go through `deepLinkStack`; web's `--link` and `--no-demo --route` skip it); `replacedPath` is unit-tested in `apps/mobile/src/ui/pages.test.ts` (also that it keeps the link from Obsidian whole), the native link itself is not verified; Einrichtung (`einr-obsidian`) for the first start's link; the connector's approval link (held on every platform, the universal link's host and path only) is unit-tested in `apps/mobile/src/ui/nativeIntent.test.ts`, its sheet is Einstellungen (`einst-ki-approve`) |
| `apps/mobile/src/screens/shared/StartFailure.tsx` | none on screen: shown only when the start fails (data from a newer version, storage), which no harness run brings about; report not verified |
| `apps/mobile/app.config.ts` | Widgets for the `widgetsPlugin` block; else native, a device build |
| `apps/mobile/src/screens/today/` | Heute |
| `apps/mobile/src/screens/shared/WeekCard.tsx`, `WeekSwitch.tsx`, `CompactAgendaRow.tsx`, `weekFill.ts`, `QuietWeek.tsx`, `quietWeekText.ts` | Heute |
| `apps/mobile/src/screens/shared/AgendaRowView.tsx` | Termine, Prüfungen, Anmeldungen (only its `KIND_SYMBOL` is used, by `EventRow`; the component itself is rendered nowhere) |
| `apps/mobile/src/screens/shared/EventRow.tsx` | Termine, Prüfungen, Anmeldungen |
| `apps/mobile/src/screens/shared/VpnNotice.tsx`, `apps/mobile/src/ui/NoticeLine.tsx`, `apps/mobile/src/ui/eduVpn.ts` | the eduVPN notice under `--network outside`: Heute (`heute-vpn`), Termine (`termine-vpn`), Prüfungen (`pruef-vpn`), Anmeldungen (`anm-vpn`), Studium (`studium-vpn`), Unterlagen (`unterlagen-vpn`); `eduVpn.ts` also Einrichtung (`einr-login`), Einstellungen (Uni-Login), Unterlagen (`unterlagen-download-toast`) |
| `apps/mobile/src/screens/shared/ModuleLine.tsx` | Unterlagen; Lernplan, Karteikarten |
| `apps/mobile/src/screens/dates/` | Termine, Prüfungen, Anmeldungen |
| `apps/mobile/src/screens/dates/SessionSheet.tsx`, `sessionHead.ts`, `sessionRoute.ts`, `GroupSheet.tsx`, `EnrollmentRow.tsx`, `enrollment.ts`, `parallelRows.ts` | also Heute; Studium (`/sitzung` opens from Heute's week, Änderungen and the module page, `/gruppe` from Heute's week and the session sheet) |
| `apps/mobile/src/screens/dates/groups.ts` | also Heute; Studium; Einstellungen (`groupLabel`: event texts, the session sheets, hidden courses in Einstellungen) |
| `apps/mobile/src/screens/dates/ExamRow.tsx`, `examState.ts` | also Heute (Prüfungszeit only) |
| `apps/mobile/src/screens/dates/TopicSheet.tsx` | also Einstellungen (Quellen und Interessen) |
| `apps/mobile/src/screens/learning/` | Lernplan, Karteikarten |
| `apps/mobile/src/screens/learning/LearningToday.tsx`, `TodayRest.tsx`, `todayModel.ts`, `ChapterSheet.tsx`, `useCodeBlock.ts`, `modulePlanModel.ts`, `planChartModel.ts`, `planWeeksModel.ts` | also Heute (its Lernen part) |
| `apps/mobile/src/screens/learning/AssistantChangesLine.tsx`, `assistantLine.ts` | also Heute (`heute-assistant`) |
| `apps/mobile/src/services/assistantChanges.ts`, `apps/mobile/src/services/connector/planChanges.ts`, `apps/mobile/src/state/assistantChanges.ts`, `apps/mobile/src/native/webConnectorPlan.ts` | Lernplan, Karteikarten (`lp-assistant*`); Heute (`heute-assistant`) |
| `apps/mobile/src/screens/learning/todayModel.ts` | also Widgets (`todayProgress` in `widgets/learn.ts`) |
| `apps/mobile/src/screens/documents/` | Unterlagen; Studium (module page) |
| `apps/mobile/src/screens/documents/ChangeList.tsx`, `DiffText.tsx`, `FileRowView.tsx`, `diffPreview.ts`, `downloadNotice.ts`, `folderLayout.ts`, `folderText.ts`, `openFolder.ts`, `useFileActions.ts`, `useSeenOnLeave.ts` | also Heute (Änderungen draws `ChangeList` and opens folders with `openFolder`) |
| `apps/mobile/src/screens/study/` | Studium |
| `apps/mobile/src/screens/study/ModuleScreen.tsx`, `StudyScreen.tsx` | also Unterlagen |
| `apps/mobile/src/screens/study/journeyModel.ts` | also Heute; Termine, Prüfungen, Anmeldungen (`semesterShort` in `ExamRow`) |
| `apps/mobile/src/screens/study/studyModel.ts` | also Lernplan (`hasExam` in `PlanList`) |
| `apps/mobile/src/screens/study/GradeCard.tsx` | also Einstellungen (opens `/zielnote`) |
| `apps/mobile/src/screens/mail/` | Postfach |
| `apps/mobile/src/screens/campus/` | Mensa; Kontakte & Orte |
| `apps/mobile/src/screens/settings/` | Einstellungen |
| `apps/mobile/src/screens/settings/TargetGradeSheet.tsx` | also Studium |
| `apps/mobile/src/screens/settings/UniLoginForm.tsx`, `SettingRow.tsx`, `profileChoices.ts`, `storageText.ts`, `deviceWord.ts`, `sourceText.ts` | also Einrichtung (`storageText`, `deviceWord` also Unterlagen; `storageText` also Heute through Änderungen' file actions) |
| `apps/mobile/src/services/connector/`, `apps/mobile/src/native/webConnector.ts`, `apps/mobile/src/ui/copyText.ts`, `CopyButton.tsx` | Einstellungen (`einst-ki`, `einst-ki-sheet`, `einst-ki-alert`, `einst-ki-approve`); Lernplan, Karteikarten (`kk-sent-row`, `kk-sent-sheet`, `kk-sent-new`, `kk-sent-flows`) |
| `apps/mobile/app/ki-bestaetigen.tsx`, `apps/mobile/src/services/connector/approval.ts`, `apps/mobile/src/native/webConnectorApproval.ts`, `apps/mobile/src/screens/settings/ApprovalSheet.tsx`, `approvalText.ts` | Einstellungen (`einst-ki-approve`) |
| `apps/mobile/src/services/mirror/`, `apps/mobile/src/state/mirror.ts`, `mirrorActions.ts`, `apps/mobile/src/native/mirrorHttp.ts`, `webMirror.ts`, `packages/uni/src/documents/mirrorManifest.ts`, `mirrorPlan.ts`, `apps/mobile/app/eigener-server.tsx` | Einstellungen (`einst-mirror`, `einst-mirror-states`) |
| `apps/mobile/src/services/sentDecks.ts`, `apps/mobile/src/services/connector/decks.ts`, `deckView.ts`, `deckArrivals.ts`, `apps/mobile/src/state/deckArrivals.ts`, `apps/mobile/src/screens/learning/DeckArrivalsLine.tsx`, `apps/mobile/src/screens/learning/deckArrivalLine.ts`, `apps/mobile/app/ki-stapel.tsx` | Lernplan, Karteikarten (`kk-arrive-*`, `kk-sent-*`) |
| `packages/core/src/agent/`, `packages/connector/`, `apps/connector/` | the AI connector: of the app's screens only Einstellungen (`einst-ki`: what the snapshot carries, the consent against it); the server itself: its unit tests (`npx vitest run packages/connector apps/connector`) |
| `apps/mobile/src/native/connectorHttp.ts`, `appAttest.ts`, `sealing.ts`, `apps/mobile/modules/app-attest/` | the AI connector on a device: App Attest, expo/fetch and expo-crypto's native AES; unit tests (`connectorHttp.test.ts`, `sealing.test.ts`), the Swift compiles on the macOS runner; running them: device, not verified |
| `apps/mobile/src/screens/onboarding/` | Einrichtung |
| `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx` | also Einstellungen (Studiengang sheet) |
| `apps/mobile/src/screens/shell/`, `apps/mobile/src/ui/pages.ts`, `apps/mobile/src/ui/navigation.tsx` | Navigation (every page) |
| `apps/mobile/src/screens/model/` | all |
| `apps/mobile/src/ui/MonthGrid.tsx`, `monthLanes.ts`, `monthPhases.ts`, `PhaseBand.tsx`, `phaseColours.ts`, `ExamSeasonTimeline.tsx`, `WindowTimeline.tsx`, `timeline.ts` | Termine, Prüfungen, Anmeldungen |
| `apps/mobile/src/ui/Hatch.tsx`, `hatchBackground.ts` | Termine (`termine-phases`), Heute (`heute-strip`), Lernplan (`wochen-chart`) |
| `apps/mobile/src/ui/EventChip.tsx` | Termine, Prüfungen, Anmeldungen; Heute (`CompactAgendaRow`, `ExamRow`); Studium (`ModuleNext` on the module page) |
| `apps/mobile/src/ui/ExamDayStrip.tsx`, `stripLine.ts` | Termine, Prüfungen, Anmeldungen; Heute (Prüfungszeit) |
| `apps/mobile/src/ui/SheetBar.tsx`, `sheetBarLayout.ts` | every sheet's bar: Einstellungen (`einst-sheet-bar-fit`, its sweep over every sheet route), Termine (`neu-bar-fit`) |
| `apps/mobile/src/ui/TileGrid.tsx` | Heute; Mensa; Kontakte & Orte |
| `apps/mobile/src/ui/Columns.tsx` | Kontakte & Orte |
| `apps/mobile/src/ui/MenuButton.tsx` | Mensa; Lernplan (the week's time menu) |
| `apps/mobile/src/ui/openDocument.ts`, `pickFiles.ts`, `pickFiles.web.ts`, `shareSheets.ts`, `apps/mobile/src/native/documentFiles.ts` | Unterlagen; Heute (Änderungen' file rows: `openDocument`, `shareSheets`, `documentFiles`); Postfach (`openDocument`, `pickFiles`: `postfach-attachment-add`) |
| `apps/mobile/src/ui/openDocument.android.ts`, `apps/mobile/src/native/documentFiles.android.ts` | Android only, on the emulator: Unterlagen (`unterlagen.md` › Android: opening, no app, Teilen, adding); Postfach (`postfach.md` › Android: the attachment) |
| `apps/mobile/src/ui/systemAppearance.ts` | Einstellungen (`einst-system-appearance`) |
| `apps/mobile/src/native/desktopPlatform.ts`, `desktopPlatform.web.ts` | the Windows app's screens, each with `--desktop`: Navigation (`nav-desktop-refresh`), Einrichtung (`einr-storage`, `einr-login`), Einstellungen (`einst-list`, `einst-unterlagen`, `einst-notifications`, `einst-quellen`), Heute (`heute-vpn`), Termine (the event's Erledigt line), Unterlagen (`unterlagen-new-select`), Lernplan (`lp-without`), Postfach (`postfach-attachment-open`) |
| `apps/mobile/src/ui/sheetFloat.ts`, `apps/mobile/src/ui/Sheet.tsx`, `apps/mobile/src/ui/SheetScreen.tsx` | every sheet; with `--desktop` Navigation (`nav-desktop-refresh`: the sync note over a sheet) |
| `apps/mobile/src/ui/TextField.tsx`, `apps/mobile/src/ui/webField.ts` | every text field's name on web, so every `textbox "…"` line of the map; Einrichtung (`einr-login`: `autocomplete` of the uni login) |
| `apps/mobile/src/screens/settings/notificationText.ts` | Einstellungen (`einst-notifications`), Notifications |
| `apps/mobile/src/screens/shell/SyncNote.tsx`, `apps/mobile/src/ui/syncNote.ts`, `apps/mobile/src/services/refreshStatus.ts` | Heute (`heute-sync-note`), then every pull (`heute-refresh`, `studium-refresh`) |
| `apps/mobile/src/ui/Screen.tsx`, `usePull.tsx`, `pullPhase.ts` | pull to refresh on every page that has it: Heute (`heute-refresh`), Termine, Prüfungen, Anmeldungen (`termine-refresh`), Studium and the module page (`studium-refresh`), Mensa (`mensa-refresh`), Postfach (`postfach-pull`); `Screen.tsx` also all |
| other `apps/mobile/src/ui/` | all; Heute first for `WeekGridView`, `GridBox`, `ParallelBox`, `boxContent`, `boxLines`, `parallelLines`, `weekBoxes`, `weekPlacement`, `textWidth`, `weekLegend`, `StyleLegend`, `exceptionLines`, `boxLineColours`, `FitRows`, `Segmented`, `examSeason`, `keep`, `layout`, `WeekBox`; Studium first for `SemesterColumns`, `GradeScale`, `RangeBar`, `SlotMeter` |
| `apps/mobile/src/state/`, `apps/mobile/src/data/` | all |
| `apps/mobile/src/debug/WidgetPreviewScreen.tsx` | Widgets |
| other `apps/mobile/src/debug/` | all |
| `apps/mobile/src/services/changes.ts` | Heute; Notifications |
| `apps/mobile/src/services/notification*.ts`, `backgroundTask.ts`, `apps/mobile/index*.ts`, `apps/mobile/src/native/expoNotifier.ts`, `notifier.ts` | Notifications; Heute (`notificationText.ts` words the change line) |
| `apps/mobile/src/services/mail.ts`, `apps/mobile/modules/mail-socket/`, `apps/mobile/src/native/mailSockets.ts` | Postfach (the sockets: Mac `--routes /debug-mail`; the demo mailbox uses none) |
| other `apps/mobile/src/native/` | native only (web runs on `expoDeps.web.ts`): the Mac. `expoDeps.ts`, `expoSecrets.ts`, `crypto.ts`: all (every start and the demo sign-in); `credentials.ts`: all, web too; `expoFiles.ts`, `files.ts`: Unterlagen; `expoTransport.ts`: the live network, which the demo replaces: not verified by a harness (`scripts/README.md` › Expo SDK upgrade, step 4) |
| `apps/mobile/src/services/mensa.ts` | Mensa |
| `apps/mobile/src/services/planView.ts` | Lernplan, Karteikarten; Heute; Studium; Widgets |
| `apps/mobile/src/services/widgetLearning.ts` | Widgets |
| `apps/mobile/src/services/documentStorage.ts`, `documents.ts` | Unterlagen; Einstellungen; Heute (counts) |
| `apps/mobile/src/services/demo.ts`, `demoCentral.ts`, `openRuntime.ts`, `refresh.ts` | all |
| other `apps/mobile/src/services/` | the areas whose data the service loads; if unsure, all |
| `apps/mobile/widgets/`, `apps/mobile/src/native/widgets.ts`, `apps/mobile/modules/widget-preview/` | Widgets |
| `apps/mobile/modules/document-files/` | Unterlagen; `SyncFolder.swift`, `SyncWatcher.swift`: sync between the student's devices, device only (`docs/sync.md` › On a device); `android/`: Unterlagen and Postfach on the emulator (`unterlagen.md` › Android, `postfach.md` › Android) and `./gradlew :document-files:connectedAndroidTest` |
| `packages/core/src/sync/`, `apps/mobile/src/services/sync/`, `apps/mobile/src/native/iCloudSync.ts`, `webSync.ts` | Einstellungen (`einst-sync`); Einrichtung (`einr-restore`); then all (merged data reaches every page) |
| `packages/relay/src/client/`, `apps/mobile/src/services/relay/`, `apps/mobile/src/state/relay*.ts`, `apps/mobile/src/native/webRelay.ts`, `relayHttp.ts`, `appAttest.ts` | Einstellungen (`einst-relay`); then as `services/sync/` (what the relay brings reaches every page) |
| `apps/mobile/assets/licenses.json`, `scripts/licenses.mjs` | Einstellungen (Lizenzen) |
| `packages/core/src/study/view/` | Heute (`agenda.ts`, `weekAgenda.ts`, `dashboard.ts`); Termine, Prüfungen, Anmeldungen (`examOverview.ts`); Studium (`modelPlan.ts`, `progress.ts`); Widgets (`widget.ts`) |
| `packages/core/src/study/timetable/` | Heute; Termine, Prüfungen, Anmeldungen; Studium; Widgets; Unterlagen (`sessionRoom.ts` in the folder screen) |
| `packages/core/src/sources/` | Heute; Termine, Prüfungen, Anmeldungen; Studium; Einstellungen (hidden courses); Widgets; Notifications (`iliasDeadlines.ts`, `lockScreen.ts` in `notificationText.ts`) |
| `packages/core/src/study/semester/`, `packages/core/data/semesters.json` | all (semester names and the calendar: Studienbeginn and Urlaubssemester in Einrichtung and Einstellungen, ≡'s semester, Lernplan, Widgets, Notifications); Heute, Studium, Termine first |
| `packages/core/src/study/exams/` | Heute; Termine, Prüfungen, Anmeldungen; Studium; Lernplan (exam dates in the plan); Widgets (Nächste Frist); Notifications |
| `packages/core/src/study/regulations/` | Termine, Prüfungen, Anmeldungen (exam dates and rules); Heute (Prüfungszeit); Studium |
| `packages/core/src/study/catalog/`, `rules/`, `plan/`, `profile.ts`, `packages/core/data/catalogs/`, `short-names.json` | all (module names and states reach every page through `ui/labels.ts` and `screens/model/`); Studium first, then Heute (ECTS, Gesamtnote; short names: the week, `heute-week-module-names`), Termine, Lernplan, Einstellungen and Einrichtung (programmes, Zielnote) |
| `packages/core/src/learning/`, `packages/core/src/studyPlan/` | Lernplan, Karteikarten; Heute (Lernen, Prüfungszeit); Studium; Widgets (Lernen) |
| `packages/core/src/central/`, `packages/core/src/events/` | Termine, Prüfungen, Anmeldungen; Heute; Studium; Lernplan (chapters); Einstellungen (Quellen und Interessen: the groups and `events/interests.ts`); Kontakte & Orte and Mensa (`central/fields.ts`: allowed links) |
| `packages/core/src/campus/` | Mensa; Kontakte & Orte |
| `packages/core/src/suggestion.ts` | Einstellungen (Fehlt etwas?) |
| `packages/core/src/time/`, `text.ts`, `hash.ts`, `moduleCode.ts`, `index.ts`, `study/index.ts`, `study/data.ts` | all |
| `packages/uni/src/ilias/`, `packages/uni/src/documents/` | Unterlagen; Heute (counts, Änderungen); Studium (search, module page); Termine, Prüfungen, Anmeldungen (`ilias/calendar.ts`: the ILIAS calendar); Postfach (`ilias/fileName.ts`: attachment names) |
| `packages/uni/src/alma/`, `packages/uni/src/ics/` | Heute (week); Termine, Prüfungen, Anmeldungen; Studium (module sessions); Widgets; Notifications (`ics/iliasCalendar.ts`: deadlines) |
| `packages/uni/src/mail/` | Postfach |
| `packages/uni/src/mensa/` | Mensa |
| `packages/uni/src/login/`, `http/`, `html/`, `access.ts`, `config.ts`, `errors.ts`, `index.ts` | Einrichtung; Einstellungen; then all (every demo sign-in); `http/` and `config.ts`'s `LIMITS` also how long a pull waits (`heute-refresh`'s unit tests, `packages/uni/src/http/closedNetwork.test.ts`) |
| `packages/demo/src/student/` | Heute; Studium; Lernplan, Karteikarten; Termine, Prüfungen, Anmeldungen (own dates); Einstellungen (the profile: Studienbeginn, Variante, Zielnote); Widgets |
| `packages/demo/src/alma/`, `packages/demo/src/ics.ts` | Heute (week); Termine, Prüfungen, Anmeldungen; Studium; Widgets |
| `packages/demo/src/ilias/`, `packages/demo/src/documents/` | Unterlagen; Heute; Studium; Termine, Prüfungen, Anmeldungen (`ilias/calendarFeed.ts`: deadlines such as "Abgabe Übungsblatt 4") |
| `packages/demo/src/mail/` | Postfach |
| `packages/demo/src/mensa.ts` | Mensa |
| `packages/demo/src/dates.ts`, `transport.ts`, `http.ts`, `index.ts` | all |
| `packages/demo/src/website.ts` | the eduVPN notice and answers under `--network outside` (`heute-vpn`, `termine-vpn`, `studium-vpn`, `unterlagen-vpn`, `einr-login`, the refresh log) |
| `packages/demo/data/central-v1/` | Heute; Termine, Prüfungen, Anmeldungen; Studium; Lernplan (`kapitel.json`); Einstellungen (`quellen.json`: Quellen und Interessen) |
| `scripts/mac-*.sh`, `scripts/rotator/` | the Mac harness: one route per device and look to prove it still shoots |
| `scripts/web-shot.mjs`, `scripts/web-steps.mjs`, `scripts/web-tap.mjs`, `apps/mobile/web-shims/`, `apps/mobile/metro.config.mjs`, `apps/mobile/src/**/*.web.ts`, `apps/mobile/src/data/webDb.ts`, `apps/mobile/src/native/webFiles.ts` | the web harness: `--build`, then every mapped feature's web runs |
| `scripts/fit-probe.mjs`, `fit-sweep.mjs`, `fit-report.mjs`, `fit-baseline.json` | the text fit: every `*-fit` command of the feature files (`heute-fit`, `termine-fit`, `studium-fit`, `lernplan-fit`, `unterlagen-fit`, `mensa-fit`, `wid-text-fit`), each without a `new` or `gone` line |
| `packages/demo/src/scenario.ts`, `packages/demo/src/edge/mail.ts`, `apps/mobile/src/native/webCentral.ts` | the scenarios only (web, `--central`, `--mensa`, `--mail`; docs/demo.md › Scenarios): Einstellungen (`einst-central`), Einrichtung (`einr-interests`), Mensa (`mensa-offline`), Postfach (`postfach-send`, `postfach-send-problem`, `postfach-empty`, `postfach-links`); `npm run journeys -- --only` their `scenario-*` ids |
| `packages/demo/src/worst.ts` | the worst case only (`--demo worst`, web): the `*-fit` commands with `--demo worst` and its first names |
| `*.test.ts`, `docs/`, other `scripts/`, test helpers anywhere (`*/testing.ts`, `*/testing/`, `*/testFixtures.ts`; no app code imports them), `apps/mobile/src/*.d.ts` (types only) | none |
