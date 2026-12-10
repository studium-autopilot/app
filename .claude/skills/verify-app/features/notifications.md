# Notifications

Local notifications, never pushed. On screen only Einstellungen › Mitteilungen. Web's notifier is a stub (denied, or granted
with `--notifications granted`) that plans and presents nothing: the PC proves texts and planning by unit tests and the rows on
web. What rings and what it says: [`docs/screens.md` › Notifications](../../../../docs/screens.md#notifications).

## How to get to it (user POV)

- Nothing to open: they arrive at their times (`notif-plan`) and after a refresh that found a change. Einstellungen ›
  Mitteilungen has the switches. iOS asks the first time after the first start.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --route /einstellungen/mitteilungen --date 2026-11-16 --time 10:30 --name <run>`.

- `notif-switches`, `notif-permission` (web for the rows; unit for the logic; Mac for the not-asked state and the system sheet)
  `apps/mobile/src/screens/settings/NotificationSettings.tsx#NotificationSettings`, `apps/mobile/src/services/notifications.ts#notificationState`
  - `WEB` (denied), both viewports → `*_einstellungen_mitteilungen.aria.txt` `button "Mitteilungen erlauben Aus In den
    iOS-Einstellungen ausgeschaltet"`, then `switch "Ausfälle und Raumänderungen …" [checked] [disabled]`, `switch
    "Änderungen in ILIAS …" [checked] [disabled]` and `switch "Neue Unterlagen …" [checked] [disabled]` (greyed under the
    switch that blocks them, their choice kept).
    `WEB --viewport iphone --tap "Mitteilungen erlauben"` → `.after.txt` `# opened: app-settings:`.
  - `WEB --notifications granted` → `switch "Mitteilungen erlauben Pflichtfristen, Prüfungen, Unterlagen und Änderungen"
    [checked]`, `switch "Ausfälle und Raumänderungen Auch neue Zeiten, für die nächsten 14 Tage" [checked]`, `switch "Änderungen
    in ILIAS Kursseiten, Texte und neue Einträge" [checked]`, `switch "Neue Unterlagen Nach einer Aktualisierung im
    Hintergrund" [checked]`.
  - `WEB --viewport iphone --notifications granted --role switch --tap "Mitteilungen erlauben"` → the first switch without
    `[checked]`, the three others `[checked] [disabled]`; the same tap twice → all four `[checked]`, none `[disabled]`.
  - `WEB --viewport iphone --notifications granted --role switch --tap "Ausfälle und Raumänderungen" --role switch --tap
    "Änderungen in ILIAS"` → both without `[checked]`, the first still `[checked]`.
  - Mac (not run): `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro" --routes
    "mitteilungen=/einstellungen/mitteilungen" --name notif-unasked` → fresh install: switch off, "Pflichtfristen, Prüfungen,
    Unterlagen und Änderungen", the three switches under it greyed. With `"mitteilungen=/einstellungen/mitteilungen::tap=Mitteilungen erlauben"` and `--name notif-permission` →
    iOS's permission alert over Einstellungen (about "„Studium Autopilot“ möchte dir Mitteilungen senden") (pressing "Allow" may be beyond the driver: harness gap, not a fail).
- Unit (each exits 0):
  - `notif-mandatory` only mandatory dates ring: no voluntary sign-up, no offer of a followed group (talks, career,
    scholarships), Pflicht only; a module's exam or deadline only while the student takes the module in its semester (a
    third-semester student gets no first-semester exam); ILIAS, own entries and Alma's windows of their courses always.
    `packages/core/src/study/exams/reminders.ts#remindsStudent`, `packages/core/src/study/exams/reminders.ts#writesExam`,
    `apps/mobile/src/services/notificationPlan.ts#remindedDates` — `npx vitest run packages/core/src/study/exams/reminders.test.ts
    apps/mobile/src/services/notificationPlan.mandatory.test.ts`
  - `notif-periods` a period rings when it opens ("Frist läuft"), a week before its end when longer than two weeks, the evening
    before its end and that morning, never the day before it opens; a window longer than two weeks a week before it closes;
    a lone "bis 12:00" on a multi-day central entry is its last day's time. Same test file, and
    `npx vitest run packages/core/src/central/adaptEvents.test.ts`
  - `notif-moved` "Prüfung verschoben", "Prüfungsraum steht fest", "Abgabe verschoben", "Frist verschoben", "Anmeldung
    verschoben", "Termine geändert": an ILIAS deadline matched by its exercise, a central date by its title and sitting; first
    read and a new central reader a baseline, nothing before a fetch under this reader, never in the demo; no move from an
    estimate, a first-named time or a past mark; "Brechtbau" is a room; a change found while off rings once on; never a room
    or ILIAS title.
    `apps/mobile/src/services/dateChanges.ts#dateChanges`, `apps/mobile/src/services/notifications.ts#tellDateChanges` —
    `npx vitest run apps/mobile/src/services/dateChanges.test.ts apps/mobile/src/services/tellDateChanges.test.ts`
  - `notif-twins` one submission from the central data and ILIAS (one module, day and time; a period by its end; 24:00 is
    23:59) rings once, by the central title (ILIAS's label when the central one is unofficial), never with ILIAS's title; other
    day or time, two ILIAS sheets or two central dates of one key ring each, and so do a central title that names no
    submission ("Abmeldung"), an ILIAS title of another sheet number or none it reads when the central one numbers it (Roman
    "IV" is 4 in either: central III next to ILIAS "Tutoriumsblatt IV" or "Quiz 4"), and a central date that isn't Pflicht or
    is a to-do (`lookUp`, whose "Erinnerung" would replace the sheet's deadline rings); a tick on either
    half ends both (Heute and the month too); a pair that forms or parts is no "verschoben", a pair moved together is told
    once, a half that leaves is told alone. `packages/core/src/study/exams/submissionTwins.ts#submissionTwins`, `apps/mobile/src/services/notificationPlan.ts#remindedDates`,
    `apps/mobile/src/services/dateChanges.ts#dateChanges` — `npx vitest run packages/core/src/study/exams/submissionTwins.test.ts
    apps/mobile/src/services/notificationPlan.twins.test.ts`. Heute and Termine list both halves (the ILIAS one with its link):
    web, `--demo edge` (S100's sheet 4 also as a central deadline): `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --expect "S100 Mathe: Abgabe
    Übungsblatt 4" --expect-aria 'button "Mi 18.11. Abgabe Übungsblatt 4 in 2 Tagen · 12:00 · Mathe"' --name <run>` → exit 0 (the
    central half's title, then the ILIAS half's own row), both rows "in 2 Tagen · 12:00" under Fristen; without
    `--demo edge` exit 1. The shared tick on screen: `termine.md` › `detail-done`. That it rings once: unit only.
  - `notif-groups` a sheet due per tutorial weekday (central `fuer`) rings the student's group's date only, the evening before
    18:00 and that morning 08:00; while their group isn't known (none, one Alma cancelled, or Alma groups on two weekdays) only
    the first open date of each sheet (one title's dates for one week's tutorials: next week's sheet of the same title rings on
    its own), the next once it is over, and the date ILIAS's submission pairs with (its reminders ring only through it); a tick on
    any date ends the sheet's reminders; picking a group, or the one range giving way to a date per weekday, tells no move, a
    real move of their own official date still does. `packages/core/src/sources/groupDates.ts#forMyGroups`,
    `packages/core/src/sources/groupDates.ts#firstUnsure`, `packages/core/src/study/exams/submissionTwins.ts#sameSubmission`,
    `apps/mobile/src/services/notificationPlan.ts#remindedDates` — `npx vitest run
    apps/mobile/src/services/notificationPlan.groups.test.ts packages/core/src/sources/groupDates.test.ts
    packages/core/src/study/exams/submissionTwins.test.ts apps/mobile/src/services/studyView.test.ts`
  - `notif-plan` deadlines the day before 18:00 and on the day 08:00 when due after 08:00; exams 7 and 1 days before 18:00;
    windows (opening 09:00, the day they close like a deadline, a talk's window that names only its opening on the talk's
    day; no evening before a talk's window that opens on the talk's day, but "nur morgen" for a one-day window with its own end,
    and "nur heute" on its day instead of "Anmeldung offen" and "endet heute", at 09:00, or 08:00 when it closes by 09:00, either
    at its later opening, never before 08:00 or once closed, also when planned after 18:00 the evening before), once
    each, also two talks of one title opening together; nothing past; the 64 nearest; hidden and ticked never. Not in any
    test: a deadline at or before 08:00, an irrelevant event. `apps/mobile/src/services/notificationPlan.ts#planNotifications`
    — `npx vitest run apps/mobile/src/services/notificationPlan.test.ts apps/mobile/src/services/notificationPlan.oneDay.test.ts`
  - `notif-text`, `notif-lock-screen` titles "Frist morgen", "Frist heute", "Anmeldung offen", "Anmeldung endet morgen", "Anmeldung nur morgen", "Anmeldung nur heute", "Anmeldung endet heute",
    "Erinnerung", "Prüfung in einer Woche", "Prüfung morgen" and the deadline and exam bodies are tested.
    `apps/mobile/src/services/notificationText.ts#notificationText` — same files.
  - `notif-withdrawal` a registered exam's "Prüfung in einer Woche" names the last day to withdraw without a reason in Prüfungen's
    words, after " · " ("Klausur B180 in 7 Tagen, 09:00 · abmelden bis Fr 29.01.": a written exam on a Monday, the Friday
    before; "bis heute", "bis morgen" seen from the day it rings), and no reminder of its own rings for it (P005). A day on or
    before the week reminder's (every oral exam's 6 working days; a written exam's one day never, at most 5 days before over
    Easter) moves that one reminder to 18:00 the evening before it, same id (Philip, 06.12.): "Prüfung in 11 Tagen",
    "Mündliche Prüfung B180 in 11 Tagen, 09:00 · abmelden bis morgen"; over Easter (Tue 30.03.2027) on Wed 17.03.; once that
    evening is over nothing rings a week before. An exam not registered, an estimated date, an interim test and rules without a
    confirmed day keep the week reminder as it was; the label is unchanged, so nothing new reaches the lock screen; a reminder
    already scheduled is replaced (body, and moved time) on the next plan, under its id. The demo student on 23.01.2027: only
    S100's (registered) week reminder names the day.
    `apps/mobile/src/services/notificationPlan.ts#remindedDates`, `apps/mobile/src/services/notificationPlan.ts#planNotifications`,
    `apps/mobile/src/services/notificationText.ts#notificationText` — `npx vitest run
    apps/mobile/src/services/notificationPlan.withdrawal.test.ts apps/mobile/src/services/notificationPlan.oral.test.ts
    apps/mobile/src/services/notificationPlan.demo.test.ts`
    (the demo test refreshes the whole demo: seconds). Not on Windows (its notifier is denied) nor web (a stub); Android
    schedules the same text through expo-notifications (device).
  - `notif-wording`: a central entry that asks to look something up (`lookUp`, "Prüfungstermine
    SS 2027 prüfen", read from the live entry) rings once on its day at 09:00 as "Erinnerung", never "Frist morgen", and moves as
    "Erinnerung verschoben"; no "(freiwillig)" on any path (voluntary deadline and exam silent; a voluntary talk and an Alma
    course's voluntary twin ring without it; own entries; a moved line); "Anmeldung" once ("Anmeldung Erfundene Exkursion: ab
    heute", the live "Tutorien-Anmeldung B180 …: ab heute", a single moved window "…: jetzt ab …", "Anmeldung jetzt" only on a
    line under "Termine geändert" whose title lacks it); ILIAS's minute 1440 "heute bis 24:00", "morgen bis 24:00", "jetzt
    morgen bis 24:00", at unchanged times, never 23:59. The reader's verbs: the adapter test.
    `apps/mobile/src/services/notificationText.ts#eventLabel`, `apps/mobile/src/services/notificationText.ts#dateChangeLine`,
    `packages/core/src/central/adaptV1/events.ts#adaptEvent` — `npx vitest run
    apps/mobile/src/services/notificationText.wording.test.ts packages/core/src/central/adaptEvents.test.ts`
  - `notif-changes-timetable`, `notif-changes-ilias` tested titles "Fällt aus", "Zeit geändert", "Raum geändert",
    "Stundenplan geändert", the reinstated and added bodies, "und n weitere", "Änderung in ILIAS" / "Änderungen in ILIAS" a line per module; the titles "Findet statt", "Neuer
    Termin", "Raum und Zeit geändert" not verified (no test, and the web delivers nothing; the same changes as rows on the page
    Änderungen: `heute.md` › `heute-changes-page`, `--demo edge`). `apps/mobile/src/services/notificationText.ts#timetableChangesText`,
    `apps/mobile/src/services/notificationText.ts#iliasChangesText`, `apps/mobile/src/services/changes.ts#tellChanges` —
    `npx vitest run apps/mobile/src/screens/today/changeText.test.ts apps/mobile/src/services/changes.test.ts
    apps/mobile/src/state/appStore.changes.test.ts`
  - `notif-switches` (logic) demo never asks by itself; "undetermined" until asked, the first switch-on asks and plans; off
    clears the plan; a ticked or hidden deadline leaves at once; demo sign-out takes the reminders. `apps/mobile/src/services/notifications.ts#replanNotifications`
    — `npx vitest run apps/mobile/src/state/appStore.test.ts apps/mobile/src/state/appStore.actions.test.ts apps/mobile/src/state/appStore.dates.test.ts`
  - `notif-new-docs` "Neue Unterlagen" / "Neue Fassung", one notification for every module folder with news (a line each for
    several), none for a first sync, either switch off, undetermined or denied; never asks. Arriving: device. `apps/mobile/src/services/notifications.ts#notifyNewDocuments`,
    `apps/mobile/src/services/notificationText.ts#newDocumentsText` — `npx vitest run apps/mobile/src/services/notifications.test.ts`
  - `notif-background-task` defined once; success, failure, expiry aborts; registered once with a 60-minute minimum, not when
    `Restricted`. When iOS runs it: device. `apps/mobile/src/services/backgroundTask.ts#registerBackgroundRefresh` —
    `npx vitest run apps/mobile/src/services/backgroundTask.test.ts apps/mobile/src/state/appStore.refresh.test.ts`
- `notif-foreground-banner` (device) banner, no sound, no badge. `apps/mobile/src/native/expoNotifierForeground.ts#showNotificationsInForeground`
- `notif-arrives` (device; no harness waits for delivery) delivered at its time with the texts above.

## Android

`apps/mobile/src/native/expoNotifier.android.ts#createExpoNotifier`, `apps/mobile/src/native/expoNotifierPermission.android.ts#androidPermission`,
`apps/mobile/src/services/notificationTarget.ts#reminderTarget`, `apps/mobile/src/native/expoNotifierPermission.android.ts#keystoreAskedMark`,
`apps/mobile/app/+native-intent.tsx#redirectSystemPath`, `apps/mobile/src/ui/startLink.ts#takeStartLink`,
`apps/mobile/plugins/android/withLockScreenNotifications.js`.

- Unit (each exits 0): `npx vitest run apps/mobile/src/native/expoNotifier.android.test.ts apps/mobile/src/ui/nativeIntent.test.ts
  apps/mobile/src/ui/startLink.test.ts apps/mobile/src/screens/settings/notificationText.test.ts apps/mobile/app.config.test.ts`
  - `notif-android-lock-screen`: `LockScreenPresentation.kt` makes every posted notification `VISIBILITY_SECRET`, right after
    expo builds it, with no public version, and the notification carries only title, body and its route (no lock-screen text,
    no `group`, whose summary expo would build unsecret); channels one per switch, asked secret, silent, high importance. The
    plugin is in `app.config.ts`'s list and replaces expo's receiver with the app's for every action of expo's installed manifest
    (`app.config.test.ts`).
  - `notif-android-permission`: a permission the app hasn't asked for on this install reads undetermined, whatever expo says
    (also "blocked", as a restored record of a prompt dismissed with Back says), a refusal denied from then on, also after a
    restart; the "asked" mark is kept in expo-secure-store only (sealed under a Keystore key that never leaves the device, and
    left out of every backup by its rules).
  - `notif-android-start-link` (R2-3, A8-2): every link from outside on Android but the first start's (`/einrichtung`, Obsidian's
    answers, which goes the router's way as on iOS) is held and pushed by the root layout once the
    store is ready and the root navigator has its state. One that reaches the running app gives the router an empty path (an
    open sheet stays). Before the app's pages showed in this process (a start, or a tap after Android ended the process, which
    the router sees as a link to the running app) it opens a detail over its page; after, its own page alone; iOS unchanged. A tap opens its page as a plain link (`NotificationTap.kt`: no cleared task).
- Emulator (by hand; AVD and build: `docs/device-setup.md`; a release build with `EXPO_PUBLIC_SA_DEBUG=1`, demo via
  `studiumautopilot://sa-debug?demo=1`):
  - APK: `aapt2 dump permissions <apk>` → no `SCHEDULE_EXACT_ALARM`, no `USE_EXACT_ALARM`.
  - Permission: Einstellungen › Mitteilungen shows the switch off (not the refusal) on a fresh install; a tap shows Android's
    prompt; "Don't allow" → `In den Android-Einstellungen ausgeschaltet`; a restart asks no more; the row opens the app's page in
    Android's settings.
  - A reminder 2 minutes out: `settings put global auto_time 0`, `cmd alarm set-time <ms of 07:58>` (root), then Neuer Termin, a
    Frist today 10:00 → `dumpsys alarm` shows it at 08:00 with a window under 2 min, RTC_WAKEUP, flags 0x20; it posts within
    that window. `dumpsys notification --noredact`: `vis=SECRET`, no `publicVersion`. Every channel reads
    `mLockscreenVisibility=-1000` (Android ignores an app's channel setting).
  - Lock screen: `locksettings set-pin 1234`, `settings put secure lock_screen_allow_private_notifications 1` (the default,
    "show all"), screen off, the reminder posts, `input keyevent KEYCODE_WAKEUP` → the locked screen shows no notification of
    the app (`screencap`; Android's own group summary of the app's notifications, `vis=PRIVATE`, shows nothing either); the same
    with `lock_screen_allow_private_notifications 0`. The control, another app's notification without a visibility of its own:
    `su 2000 cmd notification post -t Kontrolle k text` (as the shell user: under a rooted adb, as root, it is dropped) shows
    whole under "show all". After unlock the shade shows the app's whole. Clear the PIN after.
  - Backup: `bmgr enable true`, `bmgr transport com.android.localtransport/.LocalTransport`, answer the prompt with "Don't
    allow", `bmgr backupnow <package>` → the backup (`/data/data/com.android.localtransport/files/1/_full/<package>`, root, a
    tar) holds no `SecureStore` preferences and nothing of `files/` (expo-secure-store's rules take shared preferences only), but
    expo's own `sp/expo.modules.permissions.asked.xml` (asked, not blocked). `adb uninstall`, `adb install`: Android restores at
    install; Mitteilungen shows the switch off without the refusal, and a tap shows Android's prompt again. The same after a
    prompt dismissed with Back, whose backup carries expo's `blocked:…POST_NOTIFICATIONS=true`.
  - Reboot: `adb reboot` keeps every pending alarm, but with a PIN only after the first unlock (BOOT_COMPLETED); one fires after.
  - Tap: a single notification (Android bundles two or more into a group, whose row opens the app as it was) opens its date's
    detail, the app running and after `kill -9` of its process (then Back → Termine); `ActivityTaskManager: START … act=VIEW
    dat=studiumautopilot://termine/… flg=0x10000000` (no `CLEAR_TASK`, 0x8000). With the app running, on a half-written mail:
    the page opens over it, one Back returns to the mail with its text, and logcat has no `ReactNativeJS` error; also with the tap's
    intent replayed (`am start -W -a android.intent.action.VIEW -d <link> -f 0x10000000 -p <package>`). `am force-stop` cancels every pending reminder until the app's
    next start, which plans again (Android's rule for a stopped app).
  - A plain link from a cold start: `am force-stop`, `am start -a android.intent.action.VIEW -d studiumautopilot://studium/B180`
    → B180; back → Studium.
  - `notif-android-background-task` (`apps/mobile/index.android.ts`; unit: `npx vitest run apps/mobile/entry.test.ts`, the bundle's
    entry per platform and the store loaded on Android without a screen): after the first start `dumpsys jobscheduler` lists one
    job of the app in namespace `androidx.work.systemjobscheduler`, minimum latency 60 min, network required, no battery or
    charging constraint. A run as Android makes it, the process dead and the job due: Home, `kill -9` the process, `cmd alarm
    set-time` 62 min ahead (`auto_time 0`, restore after), `cmd jobscheduler run -f -n androidx.work.systemjobscheduler <package>
    <job id>` → logcat `Executing task 'studium-autopilot-refresh'`, `Finished task`, `Enqueuing worker … '60' minutes delay`,
    `Worker result SUCCESS`; with a folder chosen its files arrive, and the log's first row reads "Im Hintergrund · <time>" "OK"
    "<n> s · <n> Unterlagen geladen". A forced run before the job is due may run, or WorkManager's start in the new process may
    re-queue it from its enqueue time. Timers keep running in a run (`backgroundTask.ts` › `KEEP_TIMERS_TASK`): demo via
    `studiumautopilot://sa-debug?demo=1&network=slow`, Home, a forced run → it ends without the app in front, the row's seconds
    within the 25 s budget. `am force-stop` removes the job until the next start; a reboot keeps it
    (WorkManager's `RescheduleReceiver` on `BOOT_COMPLETED`); `dumpsys deviceidle force-idle` holds it (`readyNotDozing: false`).

## Gotchas

- Text and plan live in `apps/mobile/src/services/`: a change there is proven by the unit tests, plus Heute's change line
  (`heute.md` › `heute-changes`) when `timetableChangeLine` changes.
- The plan uses the app's clock, which web `--date` moves; Mac runs plan from today. iOS keeps 64 pending; the rest wait.
- A fresh demo has the student's switch on but iOS not asked: the row shows off without sub-rows; one tap asks.
