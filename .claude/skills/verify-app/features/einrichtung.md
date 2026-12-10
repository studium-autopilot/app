# First start (Einrichtung)

What a fresh install shows before the app (`/einrichtung`): a welcome, then one decision per screen, then Heute; opened by the
Obsidian template's link it asks only what is left (`einr-obsidian`). Every route redirects to `/einrichtung` until it is done;
a demo run signs in to the demo instead (`einr-demo-route`). Behaviour:
[`docs/screens.md` › First start](../../../../docs/screens.md#first-start-einrichtung).

## How to get to it (user POV)

- Install and open the app. Or Einstellungen › "Demo beenden" (demo only): back to the welcome (einstellungen.md).
- In Obsidian's Einrichtung on an iPhone or iPad with the app: "Angaben übernehmen", which opens the app by its link. Or the
  welcome's "Von Obsidian umsteigen", which asks Obsidian for that link.
- Inside: Los geht’s, Weiter, Zurück, a degree tab, a programme row, a semester chip, a Variante row, the fields, a storage
  row, Später (or Verbinden; user name `demo` with any password enters the demo, for App Review).

## Sub-features

`EIN` = `node scripts/web-shot.mjs --no-demo --date 2026-11-16 --time 14:00 --viewport iphone --name <run>` (ignores `--route`;
files `iphone[.after].*`; without steps `iphone.txt` is the welcome). Web is offline and in memory: no university host is
contacted. Never type real credentials (`.aria.txt` shows the password). "Weiter" is the same button on every step: count the
taps. `S<n>` = `EIN --tap "Los geht"` followed by n `--tap Weiter`.

- `einr-welcome` (web) `apps/mobile/src/screens/onboarding/WelcomeStep.tsx#WelcomeStep`
  - `EIN --viewport iphone,ipad` → `heading "Studium Autopilot" [level=1]`, `text: Für Wirtschaftswissenschaft an der Uni
    Tübingen`, `button "Los geht’s"`, `button "Von Obsidian umsteigen"`, no "Zurück", no progress bar. PNG: the icon, "Studium" over "Autopilot" in the serif; on
    the iPhone at the bottom over the button, on the iPad in the middle with the button under it, "Von Obsidian umsteigen"
    beside it, under it where it doesn't fit (×2 at 1024 pt).
  - Fit (`docs/design.md` › Line breaks; not in CI): `node scripts/web-shot.mjs --fit --no-demo --viewport
    iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, again with `--desktop`, and the login step's Verbinden and Später
    with `--tap "Los geht"` and five `--tap Weiter` → each exit 0, `fit: 0 failures`. Their groups (`no-demo`, `no-demo
    desktop`) have no entry in `scripts/fit-baseline.json`, so any failure is `new`. `--demo` changes nothing before the demo.
- `einr-join` (web; the Windows app: Electron smoke; the join itself: Vitest against the relay's fake) `apps/mobile/src/screens/onboarding/JoinSheet.tsx#JoinSheet`,
  `apps/mobile/src/screens/onboarding/joinText.ts#joinAnswerText`, `apps/mobile/src/screens/settings/relayText.ts#relayConsentParts`,
  `apps/mobile/src/native/desktopRelayKeeper.ts#desktopRelayKeeper`, `apps/desktop/src/main/relay/mainRelay.ts#createMainRelay`
  - The Windows app's welcome where the build has the relay: `EIN --desktop --relay empty --viewport iphone,ipad` → no `button
    "Von Obsidian umsteigen"` (no link from Obsidian reaches the Windows app,
    `apps/mobile/src/screens/onboarding/joinText.ts#welcomeOffersObsidian`), `button "Ich nutze die App schon auf einem anderen
    Gerät"`; without `--desktop`, and without the
    relay (`EIN --desktop`, as the Windows app's deps until the relay ships; `apps/mobile/src/screens/onboarding/joinText.ts#welcomeOffersJoin`),
    it is gone. PNG: on the iPhone a quiet button under "Los geht’s"; on the iPad on a line of its own under it, left.
  - The sheet: `EIN --desktop --relay empty --tap "Ich nutze die App"` → `button "Abbrechen"`, `heading "Mit deinen Geräten
    verbinden"`, "Richte den Abgleich zuerst auf deinem iPhone oder iPad ein und gib hier den Code ein.", the six consent parts
    ("Was geht" … "Beenden"; "Der Schlüssel kommt mit dem Code von deinem anderen Gerät", no "7 Tagen"), `textbox "Code"`
    (placeholder "K7Q2M 9XH4T 3RW8B ZP6NA"), `button "Zustimmen und verbinden"`. The button is `[disabled]` until the field holds
    20 code characters; a `U` or a 21st character shows "Der Code hat 20 Zeichen, …". A build without the relay answers a join
    "Verbinden geht mit dieser Version der App noch nicht. Ein Update bringt es." (`joinAnswerText`, reachable only by
    `--route /verbinden`).
  - With the relay's stand-in, `EIN --desktop --relay empty --tap "Ich nutze die App" --type "k7q2m-9xh4t-3rw8b-zp6na" --tap-exact
    "Zustimmen und verbinden" --wait 3000` → the sheet closed, the toast "Verbunden mit: iPhone", the welcome again (the
    stand-in's iPhone holds no profile, so the first start goes on).
  - `node scripts/web-shot.mjs --fit --no-demo --desktop --relay empty --date 2026-11-16 --time 14:00 --viewport iphone,ipad --tap
    "Ich nutze die App"` → 0 failures.
  - In the Windows app: `npm run smoke -w apps/desktop` (a first start: the button, the sheet, "not yet" from a build without the
    relay, the page refused `relay.space`, the bridge's relay calls). The join against the relay's fake (claim, label, consent
    kept, a finished first start skipped, both ways with a phone; codes run out, replaced or used; Entfernen, off on the last
    device, Vom Server löschen; the pauses): `npx vitest run apps/mobile/src/native/desktopRelayKeeper.test.ts
    apps/desktop/src/main/relay/channels.test.ts`. Words: `npx vitest run apps/mobile/src/screens/onboarding/joinText.test.ts`.
- `einr-programme` (web) `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx#ProgrammeStep`,
  `apps/mobile/src/screens/onboarding/MissingProgramme.tsx#MissingProgramme`
  - `S0` → `button "Zurück"`, `progressbar "Schritt 1 von 6"`, no "Deine Angaben", `heading "Was studierst du?" [level=1]`,
    `tab "Bachelor" [selected]` (+3 tabs), the Bachelor rows without the "B.Sc." they all share
    (`apps/mobile/src/screens/settings/profileChoices.ts#rowNames`)
    "Economics and Business Administration" `[pressed]`, "International Business Administration", "International
    Economics", then in a group of its own "Mein Studiengang fehlt". `S0 --tap Master`: ten rows without "M.Sc." (first "Accounting and Finance"), "Mein Studiengang fehlt" above Weiter on the
    PNG; `Lehramt` keeps the degrees, which differ:
    "B.Ed. Lehramt Gymnasium, Fach Wirtschaftswissenschaft", "M.Ed. …"; `Nebenfach`: "Betriebswirtschaftslehre (Bachelor)",
    "Volkswirtschaftslehre (Bachelor)". `S0 --tap "International Economics"` → that row `[pressed]`.
  - `S0 --tap "Mein Studiengang fehlt"` → that row `[pressed]`, no programme row pressed, `textbox "Welcher Studiengang?"` (placeholder
    "z. B. B.Sc. Psychologie"), "Geht ohne deinen Namen an den Entwickler, sobald du online bist. Bis er in der App ist, hast du
    Unterlagen, Termine, Karteikarten und Postfach, aber keine Module, Noten und ECTS.", `button "Weiter" [disabled]`. `--type
    "B.Sc. Psychologie"` → Weiter enabled; `--tap Weiter` → "Wann hast du angefangen?" with `progressbar "Schritt 2 von 5"` (no
    Variante, no interests) and "Deine Angaben" `button "Studiengang B.Sc. Psychologie"`. Web has no receiver: the request waits
    on the device (`apps/mobile/src/state/appStore.otherProgramme.test.ts` proves the sending). Four more `--tap Weiter` reach
    "Über dich" without "Zielnote" on the way: Vorname only. With `--desktop` the line is only "Bis er in der App ist, …": the
    Windows app sends no "Fehlt etwas?" (`apps/mobile/src/screens/settings/programmeText.ts#missingProgrammeNote`), and Studium
    says no "Wunsch geht raus". `node scripts/web-shot.mjs --desktop --route /studiengang --date 2026-11-16 --viewport iphone
    --tap "Mein Studiengang fehlt"` → `button "Fertig"` and `button "Übernehmen" [disabled]`; without `--desktop` "Senden".
  - The restricted app after it: `S0 --tap "Mein Studiengang fehlt" --type "B.Sc. Psychologie" --tap Weiter --tap Weiter --tap
    Weiter --tap Weiter --tap Später --tap "Menü"` → ≡ lists Heute, Termine, Studium, Karteikarten, Postfach, Mensa,
    Einstellungen; no Prüfungen, Anmeldungen, Lernplan, Kontakte & Orte. Heute's tiles: "Nächste Frist" and "Karteikarten" (`keine`,
    `fällig`), no ECTS, Gesamtnote or Nächste Prüfung. Studium: "B.Sc. Psychologie ist noch nicht in der App. …", `button
    "Studiengang ändern"`, the lock card "Kurse aus ILIAS".
- `einr-start` (web; Mac for the real phone and 11" iPad) `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx#StartStep`,
  `apps/mobile/src/screens/settings/profileChoices.ts#defaultStudyStart`
  - `S1 --viewport iphone,ipad` → `heading "Wann hast du angefangen?"`, `radiogroup` of 13 `radio` by study year, `radio "WS
    2026/27" [checked]` first, then "SS 2027", "WS 2025/26", "SS 2026" … "WS 2021/22", "SS 2022", "SS 2021"; `text: Jetzt im 1.
    Fachsemester`. `--tap "SS 2025"` → `radio "SS 2025" [checked]`, `Jetzt im 4. Fachsemester`; `--tap "SS 2027"` → `1.
    Fachsemester ab SS 2027`. With `--date 2027-05-10` the first radios are "WS 2027/28" (its summer cell empty), then "WS
    2026/27" `[checked]`. PNG: two columns, winter left and summer right, the lone "SS 2021" as wide as the cells above it; on
    the iPhone "Deine Angaben" at the top and the table over Weiter at the bottom; on the iPad Weiter right under the table.
- `einr-track` (web) `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx#TrackStep`
  - `S2` → `heading "Welche Variante?"`, "Economics", "Business Administration", "ohne Spezialisierung", `button "noch offen"
    [pressed]`; `--tap "Business Administration"` → it `[pressed]`.
- `einr-about` (web) `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx#AboutStep`
  - `S3` → "Über dich", `textbox "Vorname"`, `textbox "Zielnote"`; `--type Anna` → `textbox "Vorname":` with `text: Anna`; `--field Zielnote --type
    "5,0"` → `text: Eine Note von 1,0 bis 4,0.`, `button "Weiter" [disabled]`; `"1,7"` → no sentence, Weiter enabled.
- `einr-storage` (web; Mac for "Auf meinem iPad") `apps/mobile/src/screens/onboarding/OnboardingStepViews.tsx#StorageStep`
  - `S4` → `heading "Wo sollen deine Unterlagen liegen?"`, `button "iCloud Drive Auf iPhone, iPad und Mac · belegt
    iCloud-Speicher"`, `button "Auf meinem iPhone Nur auf diesem Gerät" [pressed]`; `--tap "iCloud Drive"` moves `[pressed]`.
  - The Windows app's: `S4 --desktop --viewport iphone,ipad` → `heading "Hier landen deine Unterlagen"`, `text: Auf diesem PC In
    Dokumente › Studium Autopilot, zu öffnen im Explorer und mit deinen Standard-Apps` (no button: nothing to choose), no
    "iCloud", "iPhone" or "iPad" in `.after.txt`; `S5 --desktop` → `button "Unterlagen Auf diesem PC"` in "Deine Angaben".
    `apps/mobile/src/screens/settings/storageText.ts#storageChoices`, `apps/mobile/src/screens/onboarding/stepTitle.ts#stepTitle`
    (`npx vitest run apps/mobile/src/screens/onboarding/stepTitle.test.ts`)
- `einr-login` (web; a real sign-in: nobody) `apps/mobile/src/screens/settings/UniLoginForm.tsx#useUniLogin`
  - `S5` → `heading "Mit der Uni verbinden"`, `text: Für Unterlagen, Stundenplan und Postfach`, `textbox "Benutzername"` (its
    placeholder "zxabc01"), `textbox "Passwort"`, `button "Verbinden" [disabled]`, `button "Später"`, no Weiter. PNG: on the iPhone Verbinden pinned at the bottom
    where Weiter was, Später under it; on the iPad both under the fields, Später beside Verbinden.
    `--type demo` → still `[disabled]`. `--field Benutzername --type zxtest01 --field Passwort --type nichtecht` → enabled;
    `--tap-exact Verbinden` → `text: Keine Verbindung zum Internet.`, password emptied, `[disabled]`. `--field Benutzername
    --type demo --field Passwort --type x --tap-exact Verbinden` → the demo's Heute ("Guten Tag", "3. FS · WS 2026/27",
    "Abgabe Übungsblatt 4").
  - `S5 --network outside --field Benutzername --type zxabc01 --field Passwort --type x --tap-exact Verbinden` → "ILIAS ist von
    außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an, gib dein Passwort ein und tippe auf
    Verbinden. Schon verbunden? Dann antwortet ILIAS gerade nicht, versuch es später noch einmal.", `textbox "Passwort"` emptied, `button
    "eduVPN im App Store"` (in the step, under the fields), then `button "Verbinden" [disabled]`, "Später" (nothing stored,
    nothing locked: `npx vitest run apps/mobile/src/state/appStore.vpn.test.ts`);
    `--network offline` → "Keine Verbindung zum Internet.", no eduVPN. The Windows app's: the same with `--desktop` → "… gib
    dein Passwort ein und verbinde dich. …", `button "eduVPN für Windows"` (`apps/mobile/src/ui/eduVpn.ts#vpnLoginText`, `npx
    vitest run apps/mobile/src/ui/eduVpn.test.ts`).
- `einr-back` (web) `S1 --tap Zurück` → `.after.aria.txt`: `heading "Was studierst du?"`.
- `einr-summary` (web) `apps/mobile/src/screens/onboarding/OnboardingSummary.tsx#OnboardingSummary`,
  `apps/mobile/src/screens/onboarding/onboardingSteps.ts#summarySteps`
  - `S5` → `text: Deine Angaben`, `button "Studiengang B.Sc. Economics and Business Administration"`, `button "Studienbeginn WS
    2026/27"`, `button "Variante noch offen"`, `button "Unterlagen Auf meinem iPhone"`, no Vorname or Zielnote (none given),
    then the login. `S3` lists the first three only (not the step on screen).
  - Back through a row: `EIN --tap "Los geht" --tap Weiter --tap "SS 2025" --tap Weiter --tap Weiter --tap "Studienbeginn SS
    2025"` → `progressbar "Schritt 2 von 6"`, `heading "Wann hast du angefangen?"`, `radio "SS 2025" [checked]`, and "Deine
    Angaben" keeps `button "Variante noch offen"` (reached before) without Studienbeginn.
  - Beside the step (wide iPad): `EIN --viewport ipad --tap "Los geht" --tap Weiter --tap Weiter --tap Weiter --field Vorname
    --type Anna --field Zielnote --type "1,7"` → `text: Studium Autopilot Deine Angaben`, the three buttons, `text: Vorname Anna
    Zielnote 1,7` (the step on screen, marked, not a button), then `button "Zurück"`, `progressbar "Schritt 4 von 6"`, `heading
    "Über dich"`. PNG: the column of answers at the left, the marked rows tinted with an edge, the step at the right.
- `einr-finish` (web) `apps/mobile/src/screens/onboarding/OnboardingScreen.tsx#OnboardingScreen`
  - `S5 --tap Später` → Heute: "Guten Tag" alone, "1. FS · WS 2026/27", "NÄCHSTE FRIST" "keine", "ECTS" "0" "/
    180" "OP 0 / 24", "Keine Lehrveranstaltungen in dieser Woche.", no "Abgabe Übungsblatt 4".
  - `EIN --tap "Los geht" --tap Master --tap-exact Economics --tap Weiter --tap "SS 2026" --tap Weiter --tap Weiter --type
    Anna --tap Weiter --tap Weiter --tap Später` → "Guten Tag, Anna", "2. FS · WS 2026/27", "ECTS" "0" "/ 120".
  - `S2 --tap "Business Administration" --tap Weiter --field Zielnote --type "1,7" --tap Weiter --tap Weiter --tap Später --tap
    "Seiten und Einstellungen" --tap-exact Einstellungen --tap "Deine Angaben"` → `button "Studienbeginn WS 2026/27 Ab hier
    zählen deine Fachsemester"`, `button "Variante Business Administration Deine Spezialisierung im Studiengang"`, `button
    "Zielnote 1,7 Studium zeigt, welcher Schnitt dafür nötig ist"`.
  - `S4 --tap "iCloud Drive" --tap Weiter --tap Später --tap "Seiten und Einstellungen" --tap-exact Einstellungen --tap
    "Unterlagen und Daten"` → `radio "Auf meinem iPhone iCloud Drive ist aus, die Unterlagen liegen vorerst auf diesem iPhone."
    [checked]`.
- `einr-progress` (web) `apps/mobile/src/screens/onboarding/OnboardingProgress.tsx#OnboardingProgress`: `progressbar "Schritt n
  von m"`, left-out steps not counted (`S1`: "Schritt 2 von 6"); PNG: six segments, two filled.
- `einr-obsidian` (web; the native link itself: device) `apps/mobile/src/screens/onboarding/obsidianLink.ts#readObsidianLink`,
  `apps/mobile/src/screens/onboarding/useObsidianLink.ts#useObsidianLink`, `apps/mobile/src/screens/onboarding/onboardingSteps.ts#obsidianLeftOut`.
  `OBS` = `node scripts/web-shot.mjs --no-demo --date 2026-11-16 --time 14:00 --name <run> --route
  "/einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&beginn=WS%202025%2F26&variante=economics&vorname=Kim&zielnote=1%2C7&kennung=zxkim42"`
  (a cold start from the link; files `<viewport>_einrichtung[.after].*`). Use a `kennung` other than `zxabc01`, the field's placeholder.
  The plugin itself sends no `kennung`; the link without it leaves the Benutzername empty, the rest as below.
  - `OBS --viewport iphone,ipad` → "Deine Angaben" with `button "Studiengang B.Sc. Economics and Business Administration"`,
    `button "Studienbeginn WS 2025/26"`, `button "Variante Economics"`, `button "Vorname Kim"`, `button "Zielnote 1,7"`, then
    the welcome with "Deine Angaben aus Obsidian sind übernommen." and "Karteikarten holst du danach unter Karteikarten › Aus
    Obsidian übernehmen.", `button "Los geht’s"`. PNG: on the iPhone the answers at the top, the welcome at the bottom; on the
    wide iPad the answers in the left column under the icon and name, as on the later steps.
  - `OBS --tap "Los geht"` → `progressbar "Schritt 1 von 2"`, "Wo sollen deine Unterlagen liegen?" (no interests, no
    answered step); `--tap Weiter` → "Mit der Uni verbinden", `textbox "Benutzername":` with `text: zxkim42` (the Benutzername filled in, the
    password empty), "Deine Angaben" with the five rows and Unterlagen. `--field Passwort --type nichtecht` → Verbinden enabled.
  - `OBS` with `variante=ba` `--tap "Los geht" --tap Weiter --tap Später` → "Guten Tag, Kim", "3. FS · WS 2026/27"; then
    `--tap "Seiten und Einstellungen" --tap-exact Einstellungen --tap "Deine Angaben"` → "Studienbeginn WS 2025/26",
    "Business Administration", "Zielnote 1,7".
  - A row back: `OBS --tap "Studienbeginn WS 2025/26"` → "Wann hast du angefangen?", `radio "WS 2025/26" [checked]`; `--tap
    "SS 2025" --tap Weiter` → "Wo sollen deine Unterlagen liegen?", `button "Studienbeginn SS 2025"`.
  - Part of the answers, the others invalid: `--route
    "/einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&vorname=Kim&zielnote=9&beginn=WS%202099%2F00&variante=quatsch"` →
    "Deine Angaben" lists Studiengang and Vorname only; `--tap "Los geht"` → "Wann hast du angefangen?" (`Schritt 1 von 5`),
    Weiter → "Welche Variante?", Weiter → "Über dich" with `textbox "Vorname":` with `text: Kim` and `textbox "Zielnote":` without a `text:`, Weiter →
    Unterlagen.
  - Another version: `v=2` → the plain welcome ("Für Wirtschaftswissenschaft an der Uni Tübingen"), no "Deine Angaben".
  - Asking Obsidian (`apps/mobile/src/screens/onboarding/obsidianLink.ts#OBSIDIAN_PULL_URL`): `EIN --viewport iphone,ipad` →
    `button "Von Obsidian umsteigen"` under "Los geht’s"; with the link (`OBS`) it is gone. Tapping it hands
    `obsidian://studium-autopilot?aktion=angaben-zur-app` to the system; whether Obsidian answers, and the line "Obsidian ist auf
    diesem Gerät nicht installiert. Richte die App hier ein." on a device without Obsidian: device only (web opens no app).
  - Warm start, the app on the first start: `EIN --viewport iphone,ipad --tap "Los geht" --tap Weiter --link "<the link's path>"`
    → the welcome with the answers (as `OBS`); `--tap "Los geht"` → Unterlagen, `--tap Weiter` → the Benutzername filled in. The
    same screen takes the link: `--back` after it fails with "nothing to go back to".
  - Set up already: `node scripts/web-shot.mjs --route "<the link's path>" --date 2026-11-16 --time 14:00 --viewport iphone` (the
    demo, cold) and `… --link "<the link's path>"` (warm, on Heute) → Heute ("Abgabe Übungsblatt 4"), no "Los geht", no "Kim":
    nothing of the student's changes.
  - Unit: `npx vitest run apps/mobile/src/screens/onboarding/obsidianLink.test.ts` (each parameter alone, `v`, length caps, no
    password), `apps/mobile/src/screens/onboarding/onboardingSteps.test.ts` (the short path, a reopened step, the summary),
    `apps/mobile/src/ui/pages.test.ts` (`+native-intent.tsx` keeps the link whole).
  - The link on an App Store install's first launch, which runs the binary's own bundle while the update applies from the
    second (`docs/screens.md` › First start): nobody.
- `einr-demo-route` (web) `node scripts/web-shot.mjs --route /einrichtung --date 2026-11-16 --time 14:00 --viewport iphone
  --name einr-demo` → `iphone_einrichtung.txt` is Heute ("Abgabe Übungsblatt 4"), no "Los geht’s". By design.
- `einr-interests` (web, `--central bundled`: without it web has no central data and leaves the step out)
  `apps/mobile/src/screens/onboarding/onboardingSteps.ts#onboardingSteps`, `apps/mobile/src/native/webCentral.ts#bundledCentralGet`
  - `EIN --central bundled --tap "Los geht" --expect-aria 'progressbar "Schritt 1 von 7"' --tap Weiter --tap Weiter --tap Weiter
    --tap Weiter --expect-aria 'heading "Was interessiert dich?" [level=1]'` → exit 0, the groups by kind ("Fachbereich", checkbox
    "Fachbereich Wirtschaftswissenschaft" [checked], "Fachschaft", "Initiative", …, "Stiftung"), then Weiter; without
    `--central bundled` exit 1 ("Schritt 1 von 6", and the fifth step is Unterlagen). Every other `EIN` line runs without it.
- Unit: `npx vitest run apps/mobile/src/screens/onboarding` (order, left-out steps, `stepCount`, `summarySteps`, `studyYears`,
  `stepColumn`, `sideColumns`); `npx vitest run
  apps/mobile/src/state/appStore.setup.test.ts apps/mobile/src/state/appStore.programme.test.ts`; `npx vitest run
  packages/core/src/study/plan/gradeInput.test.ts` (the Zielnote rule); `npx vitest run packages/uni/src/login
  apps/mobile/src/services/login.test.ts` (lock after a rejected password, password only in the IdP POST, outcome kinds; the
  German sentence per outcome is in no test); `npx vitest run apps/mobile/src/state/appStore.actions.test.ts` (demo refused on
  real data, `apps/mobile/src/services/demo.ts#mayEnterDemo`).
- `einr-layout` (web: on the iPhone "Deine Angaben" at the top and the step over Weiter at the bottom, the Studiengang from the
  top; on a wide iPad two columns, on `ipad-portrait` one column with Weiter under the step; Mac, not run, for the rest) `RUN` =
  `scripts/mac-sim-run.sh --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`, never `--demo`.
  - `RUN --devices "iPhone 18 Pro" --routes "einr-welcome=/,einr-programme=/::tap=Los geht,einr-start=/::tap=Los
    geht|Weiter,einr-about=/::tap=Los geht|Weiter|Weiter|Weiter" --name einr-phone` → each step on one screen, the bar from the
    second, Weiter pinned above the home indicator with the fade, chevron visible; the welcome's three parts come in one after
    the other.
  - The same routes on `--devices "iPad Air 11-inch (M4)"`, and again `--landscape` → portrait: one column about two thirds wide,
    chevron and bar on its left edge; landscape: "Deine Angaben" in a column at the left, the step beside it. Route `einr-storage=/::tap=Los geht|Weiter|Weiter|Weiter|Weiter` → "Auf meinem
    iPad".
  - `RUN --text-size extra-extra-extra-large --routes "einr-about=/::tap=Los geht|Weiter|Weiter|Weiter" --name einr-xxxl`;
    `--appearance dark`.
- `einr-restore` (web, on the in-memory stand-in for iCloud; real iCloud: device) `apps/mobile/src/state/within.ts#FIRST_SYNC_WAIT_MS`
  - `EIN --sync restore` (another device synced a profile, a passed module and a to-do) → no first start: `heading "Guten Tag"
    [level=1]`, "3. FS · WS 2026/27", `button "ECTS 6 / 180 OP 6 / 24"`, `button "Gesamtnote 2,00"`, `tab "To-dos 1"`. `EIN --sync
    empty` → the welcome as without `--sync`.
- `einr-real-login` (nobody) a real Uni-Login: Philip's device check (`scripts/README.md` › Expo SDK upgrade).

## Gotchas

- On the login step tap `--tap-exact Verbinden`: `--tap Verbinden` matches the heading "Mit der Uni verbinden" first and
  presses nothing.
- Six segments with a Variante, five without; Interessen would add one. Marked states: tab `[selected]`, picked rows `[pressed]`,
  the chip `radio … [checked]`; the check icons are blank on web.
- `demo` at the login works only without a stored login or own data; else "Uni-Login abgelehnt. Prüf Benutzername und
  Passwort.". Once finished the first start is unreachable in the same run.
