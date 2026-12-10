# Einstellungen

`/einstellungen` (≡ › Einstellungen), the list of topics. Each topic is a page `/einstellungen/<thema>` (`angaben`, `quellen`,
`mitteilungen`, `uni-login`, `ki`, `daten`, `darstellung`, `ueber`): on an iPhone it opens over the list, on an iPad it stands
beside the list as a sidebar. Each row changes only its own setting, in a pull-down, in place or in a sheet route (`/vorname`,
`/studiengang`, `/urlaubssemester`, `/zielnote`, `/quellen`, `/uni-login`, `/aktualisierungen`, `/lizenzen`, `/wunsch`,
`/ki-assistent`, `/eigener-server`, `/abgleich`). `/zielnote` is shared with Studium (`studium.md`).
Behaviour: [`docs/screens.md` › Einstellungen](../../../../docs/screens.md#einstellungen).

## How to get to it (user POV)

- ≡ › Einstellungen. iPhone: a topic opens its page, Zurück returns to the list. iPad: a topic in the sidebar shows its page
  beside it. A row opens its sheet or pull-down; the sheet's Abbrechen / Fertig returns. Also: Studium's grade card opens
  `/zielnote`; lock cards and Unterlagen' "Uni-Login eintragen" open `/uni-login`; Termine's filter opens `/quellen` and
  `/wunsch`; a link to a topic opens it over the list; a link to a sheet opens it on top of Heute.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 14:00 --name <run>` (run with `--viewport iphone` unless said);
`WEBE` = `WEB --route /einstellungen`; `WEBT <thema>` = `WEB --route /einstellungen/<thema>` (iPhone: the topic's page; iPad:
the sidebar with it chosen); `REAL` = `WEB --no-demo --tap "Los geht" --tap Weiter --tap Weiter --tap Weiter --tap Weiter --tap
Weiter --tap Später --tap "Seiten und Einstellungen" --tap-exact Einstellungen` (signed out, offline). Demo: B.Sc. Economics and
Business Administration, Studienbeginn WS 2025/26, Variante Economics, Zielnote 2,0, 4 of 23 groups followed, no Vorname. Never
`--tap Senden` on `/wunsch`; never type real credentials (`.aria.txt` shows the password). Screens at the other sizes and looks:
`--viewport ipad-portrait`, `--dark`, `--text-scale 3.12` (AX5).

- `einst-list`, `einst-split`, `einst-layout` (web; Mac for fit) `apps/mobile/src/screens/settings/SettingsScreen.tsx#SettingsScreen`,
  `apps/mobile/src/screens/settings/TopicList.tsx#TopicList`, `apps/mobile/src/screens/settings/topics.ts#TOPIC_GROUPS`
  - `WEBE` → `heading "Einstellungen" [level=1]`, `button "Deine Angaben, Studiengang, Studienbeginn und Zielnote"`, `text:
    Studium`, `button "Quellen und Interessen 4 Gruppen"`, `button "Mitteilungen Aus"`, `text: Verbindungen`, `button
    "Uni-Login Verbunden"`, `button "KI-Assistenten Aus"`, `button "Unterlagen und Daten"`, `text: App`, `button "Darstellung"`, `button "Über die App"`, `text:
    Kein offizielles Angebot der Universität Tübingen.`. PNG: the owner card alone, then three framed groups, line symbols.
  - `WEBE --viewport ipad,ipad-portrait` → the same list in a sidebar card, `button "Deine Angaben, …" [pressed]`, then
    `heading "Deine Angaben" [level=1]` and its rows beside it; PNG: the card down to the bottom margin, on `ipad` every topic
    on one line, on `ipad-portrait` "Quellen und Interessen" over two beside "4 Gruppen".
  - `REAL` → `button "Quellen und Interessen Keine"`, `button "Uni-Login Eintragen"`, `button "Unterlagen und Daten Fehler"`.
  - Grouping and widths (unit): `npx vitest run apps/mobile/src/screens/settings/topics.test.ts`. That test pins the tones too:
    "Mitteilungen Aus" amber on iOS when the system has them off, grey in the Windows app (`WEBE --desktop`), which has none
    (`apps/mobile/src/screens/settings/topics.ts#topicState`; the PNG shows the colour, `.aria.txt` doesn't).
- `einst-topic-nav` (web) `apps/mobile/src/screens/settings/topics.ts#settingsView`, `apps/mobile/src/ui/pages.ts#deepLinkStack`
  - `WEBE --tap "Quellen und Interessen"` → `button "Zurück"`, `heading "Quellen und Interessen" [level=1]`.
    `WEBT quellen --tap Zurück` → `heading "Einstellungen" [level=1]` (the list under a link to a topic).
  - `WEBE --viewport ipad --tap Mitteilungen` → `button "Mitteilungen Aus" [pressed]`, `heading "Mitteilungen" [level=1]`, `button
    "Mitteilungen erlauben …"`; the same for `WEBT mitteilungen --viewport ipad,ipad-portrait`.
  - `WEB --route /einstellungen/xyz --viewport iphone,ipad` → iPhone the list; iPad Deine Angaben beside it.
  - ≡ on a topic: `WEBT daten --tap "Seiten und Einstellungen"` → `button "Einstellungen" [pressed]`.
- `einst-vorname` (web) `apps/mobile/src/screens/settings/FirstNameSheet.tsx#FirstNameSheet`
  - `WEBT angaben --tap Vorname --type Lena --tap Sichern` → `button "Vorname Lena Für die Begrüßung auf Heute"`, last line
    "Vorname gesichert."; plus `--tap Zurück` → `button "Deine Angaben, Lena, Studiengang, Studienbeginn und Zielnote"`, the
    owner card's monogram "L". `WEB --route /vorname --type Alexandra --tap Sichern` →
    onto Heute, `heading "Guten Tag, Alexandra" [level=1]`.
  - `WEBT angaben --tap Vorname --type Lena --tap Sichern --tap Vorname --type "" --tap Sichern` → "Eintragen" again, "Vorname
    entfernt.". `WEBT angaben --tap Vorname --tap Sichern` → `.after.txt` equals `.txt` (no toast).
- `einst-studiengang` (web) `apps/mobile/src/screens/settings/ProgrammeSheet.tsx#ProgrammeSheet`, `apps/mobile/src/services/studyActions.ts#writeProfile`
  - `WEBT angaben --tap Studiengang` → `tab "Bachelor" [selected]`, `button "Economics and Business Administration"
    [pressed]` (a tab's rows without the degree they share, `profileChoices.ts#rowNames`), "Studiengang fehlt?"; `--tap Master` →
    ten rows from "Accounting and Finance" to "Quantitative Data Science Methods - …", none with "M.Sc.".
  - `WEBT angaben --tap Studiengang --tap "International Economics"` → closes; Studiengang "B.Sc. International Economics",
    Variante "noch offen"; plus `--tap Variante` → options "International Economics", "Double-Degree-Variante",
    "Triple-Degree-Variante", `option "noch offen" [selected]`.
  - `WEBT angaben --tap Studiengang --tap "International Business Administration"` → `text: Variante International Business
    Administration Dein Studiengang hat nur diese eine` (not a button; PNG greyed, nothing to choose).
- `einst-studienbeginn`, `einst-variante` (web stand-in menus; Mac for the native tick)
  - `WEBT angaben --tap Studienbeginn` → `dialog` › `listbox`, 13 options "SS 2027" … "SS 2021", `option "WS 2025/26"
    [selected]`; `--tap "WS 2024/25"` → `button "Studienbeginn WS 2024/25 Ab hier zählen deine Fachsemester"`.
  - `WEBT angaben --tap Variante` → "Economics" `[selected]`, "Business Administration", "ohne Spezialisierung", "noch offen";
    `--tap "noch offen"` → state "noch offen".
- `einst-urlaub` (web) `apps/mobile/src/screens/settings/LeaveSheet.tsx#LeaveSheet`
  - `WEBT angaben --tap Urlaubssemester` → "WS 2025/26", "SS 2026", "WS 2026/27", "SS 2027", each holding `checkbox "<semester>
    als Urlaubssemester"`. `--tap "WS 2025/26" --tap Fertig` → state "WS 2025/26"; `--tap "WS 2025/26 als" --tap "SS 2026 als"
    --tap Fertig` → "2 Semester". `WEB --route /urlaubssemester --role checkbox --tap "SS 2026"` → that box `[checked]` alone.
- `einst-zielnote-sheet`, `einst-zielnote-row` (web) `apps/mobile/src/screens/settings/TargetGradeSheet.tsx#TargetGradeSheet`
  - `WEB --route /zielnote` → `textbox "Zielnote":` with `text: 2,0`. `--type "1,7" --tap Sichern` → Heute `button "Gesamtnote 2,16
    Zielnote 1,7"`, "Zielnote 1,7 gesichert."; `--type "" --tap Sichern` → "Zielnote entfernt.", `button "Gesamtnote 2,16"`;
    `--type "5,5"` → "Eine Note von 1,0 bis 4,0.", `button "Sichern" [disabled]`.
  - `WEBT angaben --tap Zielnote --type "1,7" --tap Sichern` → back on Deine Angaben, `button "Zielnote 1,7 Studium zeigt, welcher
    Schnitt dafür nötig ist"`.
- `einst-quellen`, `einst-quellen-fold`, `einst-quellen-empty` (web; a refresh bringing groups: not verified, web is offline)
  `apps/mobile/src/screens/settings/SourcesSheet.tsx#SourcesContent`, `apps/mobile/src/screens/settings/GroupRows.tsx#GroupRows`,
  `apps/mobile/src/screens/settings/ChannelIcon.tsx#ChannelIcon`, `packages/core/src/events/interests.ts#DEFAULT_FOLLOWED_GROUPS`
  - `WEBT quellen` → `text: Themen`, eight `switch "<Thema>" [checked]` ("Kurse & Sprachen" … "Aus ILIAS"), the note "Gilt für
    Termine, Heute, …"; then the 23 groups under their kind (`text: Fachbereich`, `Fachschaft`, `Initiative`, `Universität`,
    `Stiftung`), each `button "<Name>, <channels in words>"` ("Fachbereich Wirtschaftswissenschaft, Website wird gelesen,
    Instagram bald, Newsletter wird gelesen") holding `checkbox "<Name> folgen"`, four `[checked]`; "Mit dem Kreis folgst du
    einer Gruppe. …", `button "Quelle fehlt?"`, `text: Ausgeblendete Lehrveranstaltungen Keine`. PNG: each group's channel
    symbols under its name (globe, Instagram's glyph, newspaper, envelope), the planned Instagram ones greyed. With `--desktop`
    (the Windows app's, without reminders, widgets or taps) "Gilt für Termine und Heute. …" and "… Öffnest du eine Gruppe, …"
    (`apps/mobile/src/screens/settings/sourceText.ts#topicNote`, `#groupNote`; `npx vitest run
    apps/mobile/src/screens/settings/sourceText.test.ts`).
  - `WEBT quellen --tap "Fachbereich Wirtschaftswissenschaft, Website"` → that button `[expanded]`, its checkbox still `[checked]`,
    then `text: Website Wird gelesen · zuletzt vor 6 Tagen Instagram Bald · noch nicht gelesen Newsletter Wird gelesen · zuletzt
    vor 6 Tagen`; the same tap twice → no `[expanded]`, no "Wird gelesen" text.
  - `WEBT quellen --tap "Fachbereich Wirtschaftswissenschaft folgen" --tap Zurück` → `button "Quellen und Interessen 3 Gruppen"`;
    with `--tap "WiSo-Fakultät folgen"` instead → "5 Gruppen".
  - `WEB --route /quellen` → the same content in the sheet: `heading "Quellen und Interessen" [level=1]`, `button "Fertig"`, `text: Themen` ….
  - `REAL --tap "Quellen und Interessen"` → `text: Die Gruppen kommen mit den zentralen Daten.`, `button "Aktualisieren"`.
  - The words per channel state (unit): `npx vitest run apps/mobile/src/screens/settings/sourceText.test.ts`.
- `einst-quellen-web` (web; what the browser shows: device, not verified) `apps/mobile/src/screens/settings/GroupRows.tsx#WebsiteRow`,
  `packages/core/src/central/schemas/sources.ts#GROUP_LINK_DOMAINS`. Demo: every group has one to three websites (`webseiten`).
  - `WEBT quellen --tap "Freie Fachschaft, Website"` → after `text: Website Wird gelesen … Instagram Bald · noch nicht gelesen`,
    `button "Startseite, ffwtuebingen.de, öffnet im Browser"` and `button "Aktuelles, ffwtuebingen.de, öffnet im Browser"`. PNG:
    Safari's symbol on a muted disc in the channels' column, the host under the title, a chevron.
  - `WEBT quellen --tap "WiWi-Netzwerk, Noch"` → `text: Der Abgleich liest diese Gruppe noch nicht.`, then `button "Startseite,
    wiwi-netzwerk.com, öffnet im Browser"`; PNG: the sentence starts where "Startseite" does.
  - `WEBT quellen --tap "Freie Fachschaft, Website" --tap "Startseite, ffwtuebingen"` → `.after.txt` `# opened:
    https://www.ffwtuebingen.de/`.
  - `WEBT quellen --viewport ipad --tap "Prüfungsamt, Website"` → `button "Wirtschaftswissenschaft, uni-tuebingen.de, öffnet im
    Browser"`, `Prüfungstermine`, `Fristen`; PNG: the host on the right of each row.
  - `WEBT quellen --viewport iphone --text-scale 3.12 --tap "Rethinking Economics"` → `.after.txt` has the host with no soft
    hyphen (U+00AD); PNG: "rethinkingtue" over ".wordpress.com", no hyphen
    (`apps/mobile/src/screens/settings/sourceText.ts#websiteHostLine`).
  - Reading, hosts and limits (unit): `npx vitest run packages/core/src/central/adaptSources.test.ts
    apps/mobile/src/screens/settings/sourceText.test.ts`.
- `einst-hidden` (web) `WEB --tap "S220 Quant. Methoden, Vorlesung, 16:15" --tap "Besuche ich nicht" --tap "Seiten und
  Einstellungen" --tap-exact Einstellungen --tap "Quellen und Interessen"` → `text: Ausgeblendete Lehrveranstaltungen`, `button
  "S220 Quantitative Methods in Economics and Business Administration Einblenden Vorlesung · Gruppe 1"`; plus `--tap
  Einblenden` → "Keine" again.
- `einst-uni-login`, `einst-uni-login-form` (web; Mac for the native alert; other university answers: not verified, web is
  offline) `apps/mobile/src/screens/settings/LoginSettings.tsx#LoginSettings`, `apps/mobile/src/screens/settings/UniLoginSheet.tsx#UniLoginSheet`
  - `WEBT uni-login` → `button "demo Verbunden Lädt Unterlagen, Kalender und Stundenplan"`, `button "Demo beenden Löscht die
    Daten der Demo"`. `--tap "demo Verbunden"` → "Uni-Login", "Fertig", "demo", "Demo", "Abmelden". `WEB --route /uni-login --tap
    Abmelden` → `alertdialog "Abmelden?"` "Das beendet die Demo und löscht ihre Daten und Dateien."; `--tap Abmelden --tap
    Abbrechen` → unchanged; `--tap Abmelden --tap Abmelden` → the welcome, "Abgemeldet.".
  - `REAL --tap "Uni-Login Eintragen" --tap "Uni-Login Eintragen"` → `button "Abbrechen"`, `textbox "Benutzername"`, `button "Verbinden" [disabled]`. `--field
    Benutzername --type zxtest01 --field Passwort --type nichtecht --tap Verbinden` → `text: Keine Verbindung zum Internet.`,
    password emptied, `[disabled]`. Outside the university network the same form answers with eduVPN: `einrichtung.md`
    `einr-login`.
  - `REAL --tap "Uni-Login Eintragen" --tap "Uni-Login Eintragen" --field Benutzername --type demo --field Passwort --type x --tap Verbinden` → back with
    `button "demo Verbunden …"`, and `text: Verbunden.` last. Run it alone (Gotchas).
- `einst-demo-end` (web) `WEBT uni-login --tap "Demo beenden"` → `heading "Studium Autopilot"`, `button "Los geht’s"`; plus `--tap
  "Los geht"` → `heading "Was studierst du?" [level=1]`. Relaunching with the flag inside the demo: not verified.
- `einst-ki`, `einst-ki-sheet`, `einst-ki-alert` (web against the stand-in connector; the real server, App Attest and the
  share sheet: device, not verified) `apps/mobile/src/screens/settings/AssistantSettings.tsx#AssistantSettings`,
  `apps/mobile/src/screens/settings/AssistantSheet.tsx#AssistantSheet`, `apps/mobile/src/screens/settings/AssistantCode.tsx#AssistantCode`,
  `apps/mobile/src/screens/settings/useConnectionAlerts.ts#useConnectionAlerts`, `apps/mobile/src/native/webConnector.ts#webConnector`,
  `apps/mobile/src/screens/settings/codeWatch.ts#watchCode`, `apps/mobile/src/screens/settings/connectionAlertQueue.ts#connectionAlertQueue`,
  `apps/mobile/src/screens/settings/consentText.ts#CONSENT_PARTS`, `apps/mobile/src/screens/settings/AssistantGuideViews.tsx#AssistantStep`,
  `apps/mobile/src/screens/settings/GuideShot.tsx#GuideShot`, `apps/mobile/src/screens/settings/assistantGuide.ts#GUIDES`.
  Every page load is a new install: the page links through the sheet; the stand-in's claude.ai connects 4 s after a code.
  - `WEBT ki` → `button "Assistenten verbinden Claude, ChatGPT oder einen anderen"`, `button "Was dein Assistent darf"`.
    `--connector unsupported` → `button "Assistenten verbinden Auf diesem Gerät nicht möglich"` greyed.
  - `WEBT ki --tap "Assistenten verbinden"` → "Abbrechen", "KI-Assistent", `progressbar "Schritt 1 von 8"`, `heading "Welchen
    Assistenten nutzt du?"`, `button "Claude claude.ai oder die Claude-App am Rechner"`, `button "ChatGPT …"`, `button "Claude Code Im
    Terminal auf deinem Rechner"`, `button "Codex …"`, `button "Anderer Assistent …"`.
  - `… --tap-exact Claude` → `button "Zurück"`, `heading "Was dein Assistent darf"`, the seven groups from "Was dein Assistent
    lesen kann" to "Löschen", "Was dein Assistent dir schicken kann" fourth with "Kartenstapel für Karteikarten. …", "Was dein
    Assistent im Lernplan ändern kann" fifth with "Kapitel und Unterkapitel als verstanden abhaken …",
    `button "Datenschutzerklärung"`, `button "Zustimmen und verbinden"`.
  - `… --tap "Zustimmen und verbinden"` → "Abbrechen", `progressbar "Schritt 3 von 8"` and "3 von 8", `heading "Öffne Claude"`,
    "Öffne claude.ai im Browser …", `button "claude.ai öffnen"`, `button "Anleitung von Anthropic"`, `button "Weiter"`. Each
    `--tap-exact Weiter` is the next step, one thing to do per page: `heading "Öffne die Connectoren"`, `heading "Lege einen
    Connector an"`, then `heading "Trag Name und Adresse ein"` (`progressbar "Schritt 6 von 8"`) with `img "Bild:
    „Benutzerdefinierten Connector hinzufügen“ auf claude.ai"`, "Name" "Studium Autopilot" and "Adresse"
    `https://mcp.studium-autopilot.de/mcp`, each with `button "Kopieren"`; then `heading "Füge ihn hinzu und melde dich an"` with
    the picture again (its button framed). `--tap-exact ChatGPT` instead → `heading "Öffne ChatGPT"`, `button "chatgpt.com öffnen"`,
    "Anleitung von OpenAI", and four `Weiter` on `heading "Erstelle das Plugin"` with chatgpt.com's dialog; "Anderer Assistent"
    three steps and no guide link. On the name page `--role button --tap Kopieren` → `# copied: Studium Autopilot` and `button
    "Kopiert"` (the clipboard on a device: not verified on the web). `--tap-exact "Claude Code"` instead → `progressbar "Schritt 3
    von 6"`, `heading "Öffne das Terminal"`; plus `--tap-exact Weiter` → `heading "Füge Studium Autopilot hinzu"`, "Terminal" with
    `$ claude mcp add --transport http --scope user studium-autopilot https://mcp.studium-autopilot.de/mcp` and `button
    "Kopieren"` (`--role button --tap Kopieren` → `# copied: claude mcp add …`, the whole command); plus `--tap-exact Weiter` →
    `heading "Melde dich an"`, `$ claude mcp login studium-autopilot`, "Ohne Browser" naming „--no-browser“. `--tap-exact Codex` →
    the same with `$ codex mcp add studium-autopilot --url https://mcp.studium-autopilot.de/mcp`, `$ codex mcp login
    studium-autopilot`, "Anleitung von OpenAI". `button "Zurück"` goes one step back. After the last step `--tap-exact Weiter` →
    the code's page: `progressbar "Schritt 8 von 8"`, `heading "Bestätige die Verbindung"`, "Mit einem Tipp" naming „In der App
    bestätigen“, the QR code and „Ja, verbinden“, "Mit dem Code" with `K7QM-4XPA-01`, "Gültig bis HH:MM · nur einmal gültig",
    "Wartet auf deinen Assistenten", the footnote (with the default stand-in the guide ends 4 s after the code; run it with
    `--connector connected` and `--tap-exact Ja` after the consent to stay there). `--connector offline` instead → "Keine
    Verbindung zum Server. Versuch es gleich noch einmal.", `button "Noch einmal versuchen"`. `--connector seal-fails` instead →
    "Die App konnte die Verbindung auf diesem Gerät nicht vorbereiten. Es ist nichts Neues verbunden; versuch es noch einmal.",
    "Noch einmal versuchen"; plus `--tap Abbrechen` → `button "Assistenten verbinden Claude, ChatGPT oder einen anderen"` (the
    link taken back).
  - A refused link names its cause: `WEBT ki --connector <start> --tap "Assistenten verbinden" --tap-exact Claude --tap "Zustimmen
    und verbinden" --wait 2000` → `link-off` "Verbinden ist auf unserem Server gerade ausgeschaltet. …", `link-refused` "Unser
    Server hat die Bestätigung der App abgelehnt. …", `link-expired` "Die Bestätigung der App hat zu lange gedauert. …",
    `link-used` "Diese Bestätigung wurde schon einmal verwendet. …", `link-full` "Auf unserem Server ist gerade kein Platz für
    neue Verbindungen. …", `link-today` "Der Server nimmt heute keine neuen Verbindungen mehr an. …", `link-open-today` "Für heute
    sind alle Verbindungen von Geräten wie diesem vergeben. …", `apple` "Apple konnte die App gerade nicht bestätigen. …",
    `key-fails` (a device that links through gates, as Android: its key attestation fails) "Dieses Gerät konnte die App gerade
    nicht bestätigen. …", `work-fails` (the same with no key attestation, refusing the server's work) "Unser Server verlangt eine
    Bestätigung, die dieses Gerät nicht leisten kann. …"; only `apple` names Apple. Fit: each with `--fit --viewport iphone,ipad-narrow,ipad-portrait,ipad`, and again with `--demo worst`
    → exit 0. The reading of each refusal and that no two share a sentence: `npx vitest run
    apps/mobile/src/services/connector/linkFailure.test.ts`.
  - On `ipad` and `ipad-portrait` a step's words and its picture stand side by side. Words and pictures of each assistant (unit):
    `npx vitest run apps/mobile/src/screens/settings/assistantSteps.test.ts`.
  - `… --wait 5000` → the end of the guide: "Verbunden", "claude.ai", "Im Chat" with "Unten links auf „+“, dann „Connectoren“ …",
    "Frag zum Beispiel" and `button "Fertig"`, under `alertdialog "Neue Verbindung: claude.ai"` "Seit heute HH:MM kann
    claude.ai dein Studium lesen. Warst du das?", `button "Nein, trennen"`, `button "Ja"`. With `--connector end-fails`, plus
    `--tap "Nein, trennen"` → the toast "Keine Verbindung zum Server. Versuch es gleich noch einmal."; plus `--tap Fertig` →
    `button "claude.ai Neu Neu · seit heute HH:MM"`.
  - `WEBT ki --viewport iphone --connector connected --time 10:00 --tap "Assistenten verbinden" --tap-exact "Claude Code" --tap "Zustimmen
    und verbinden" --tap-exact Ja --tap-exact Weiter --tap-exact Weiter --tap-exact Weiter --clock 601000` → "Abgelaufen", "Neuen Code anzeigen" (the expiry's own redraw: after it
    the sheet asks no more; `connected` because the stand-in pairs only in the default start, whose connection would end the guide).
    A code that ran out during the steps is renewed on the way: the same run with `--clock 601000` before the last `--tap-exact
    Weiter` and `--wait 1500` → "Bestätige die Verbindung" with `K7QM-4XPA-02`, no "Abgelaufen".
  - A linked device: the same run up to `--tap-exact Ja`, then `--tap Abbrechen --tap "Weiteren Assistenten verbinden" --tap-exact ChatGPT` → no consent,
    `heading "Öffne ChatGPT"` after `progressbar "Schritt 2 von 7"`.
  - `WEBT ki --connector connected --tap "Assistenten verbinden" --tap-exact Claude --tap "Zustimmen und verbinden" --tap-exact Ja --tap Fertig` →
    `button "claude.ai seit … · zuletzt aktiv …"`, `button "chatgpt.com seit …"`, `button "Weiteren Assistenten verbinden …"`,
    "Zuletzt gesendet heute HH:MM", "Auf dem Server bis" with the day 30 days on, `button "Alle trennen und löschen"`; on `ipad`
    the sidebar's `button "KI-Assistenten 2 Verbindungen" [pressed]`.
  - The documents' text (docs/connector.md › Document text): the same run → "Text deiner Unterlagen" under Daten with "Noch keine
    Unterlagen mit Text" (the web page indexes no PDF text right after linking); `--connector text-off`, the same taps without
    `--tap-exact Ja` → "Auf dem Server noch nicht verfügbar". What goes, when, from which consent: `npx vitest run
    apps/mobile/src/state/appStore.documentText.test.ts apps/mobile/src/screens/settings/assistantText.test.ts
    packages/connector/src/text`.
  - `--connector ended`, the same up to `--tap-exact Ja`, then `--tap "hat dein Studium gelesen"` → `alertdialog "Eine Verbindung
    hat dein Studium gelesen"` "Von … bis … war ein Programm auf deinem Rechner von claude.ai verbunden, jetzt nicht mehr. …",
    `button "OK"`.
  - `WEBT ki --tap "Was dein Assistent darf"` → "Was dein Assistent darf", "Fertig", the seven groups, no "Zustimmen und
    verbinden".
  - The one-time notice for a link agreed to under an older consent (1: before decks, 2: before plan changes), saying what came
    since (`apps/mobile/src/screens/settings/consentText.ts#consentNotice`; unit: a web page load is always a new link): `npx vitest run
    apps/mobile/src/screens/settings/connectionAlertQueue.test.ts apps/mobile/src/state/appStore.sentDecks.test.ts -t notice` →
    after every "Neue Verbindung" alert, once; OK stores it. When the app announces decks to the server
    (`apps/mobile/src/services/connector/common.ts#clientOf`): a new link as it is made, an old one only once OK was tapped, which
    asks the server at once (same run). The notice's words against the consent: `consentText.test.ts`. What such a link uploads
    (`apps/mobile/src/services/connector/agentInput.ts#agentCards`): `npx vitest run apps/mobile/src/state/appStore.deckStats.test.ts`
    → no `stats` and no paused deck until OK, then both with the next upload; a new link has them from its first.
  - Words, states and the flows behind them (unit): `npx vitest run apps/mobile/src/screens/settings/assistantText.test.ts
    apps/mobile/src/state/appStore.connector.test.ts`; when the sheet asks, the alert's answers and the consent against the
    snapshot's fields: `npx vitest run apps/mobile/src/screens/settings/codeWatch.test.ts
    apps/mobile/src/screens/settings/connectionAlertQueue.test.ts apps/mobile/src/screens/settings/consentText.test.ts`.
  - What the snapshot tells the assistant about flashcards (unit; what the stand-in receives no harness shows: it opens no
    snapshot) `apps/mobile/src/services/connector/agentInput.ts#agentCards`, `packages/core/src/agent/cards.ts#agentDeckStats`,
    `packages/connector/src/tools/studyPlan.ts#studyPlan`: `npx vitest run apps/mobile/src/services/connector/agentCards.test.ts
    apps/mobile/src/services/connector/agentInput.test.ts packages/core/src/agent packages/connector/src/tools/studyPlan.test.ts`
    → every deck's statistics equal `learning.stats` for that deck (the numbers its Statistik shows), the sealed snapshot holds
    no card text, `study_plan` filters decks by module, cleans their names and cuts 150 decks between modules.
- `einst-ki-approve` (web against the stand-in connector; the universal link, App Link and the app's scheme opening the app,
  and the real server: device, not verified) `apps/mobile/src/screens/settings/ApprovalSheet.tsx#ApprovalSheet`,
  `apps/mobile/src/screens/settings/approvalText.ts#approvalHead`, `apps/mobile/src/services/connector/approval.ts#answerApproval`,
  `apps/mobile/src/native/webConnectorApproval.ts#webApprovals`. "Anmeldung bestätigen" (`/ki-bestaetigen?anfrage=<token>`, docs/connector.md
  › Approving in the app); the stand-in's token names its state (`webApprovalToken`: `webApproval-<state>-` and `x` to 64 characters, below
  `TOKEN(<state>)`). Every page load is a new install, so the sheet shows the consent first.
  - `WEB --route "/ki-bestaetigen?anfrage=TOKEN(web)"` → "Abbrechen", `heading "Anmeldung bestätigen"`, "Diese App ist noch mit keinem
    KI-Assistenten verbunden. …", the consent's groups, `button "Datenschutzerklärung"`, `button "Zustimmen und verbinden"`.
  - `… --tap "Zustimmen und verbinden"` → `heading "Verbinden mit claude.ai"`, "claude.ai kann dann dein Studium lesen und ändern, was du
    beim Verbinden erlaubt hast.", "Tippe nur auf Ja, wenn du diese Anmeldung gerade selbst begonnen hast. …", `button "Ja, verbinden"`,
    `button "Nein"`. `TOKEN(local)` instead → "ein Programm auf deinem Rechner", "Herausgeber: claude.ai"; `TOKEN(to)` → "Der Zugang geht
    an: claude.com"; `TOKEN(full)` → "Alle 3 Plätze sind belegt. …", `button "Ablehnen"`, no "Ja, verbinden"; `TOKEN(expired)` → "Diese
    Anmeldung ist abgelaufen. Starte sie im Browser neu.", `button "Schließen"`; `anfrage=nothing` (no tap) → "Dieser Link gehört zu
    keiner Anmeldung. …".
  - `… --tap "Ja, verbinden"` → "Bestätigt", "Wechsle zurück in den Browser, dort geht es weiter.", `button "Fertig"`; `--tap-exact Nein`
    instead → "Abgelehnt", "Die Anmeldung im Browser ist beendet. Es ist nichts verbunden.".
  - Fit: the request and each end with `--fit --viewport iphone,ipad-narrow,ipad-portrait,ipad`, and the request again with `--demo worst`
    → exit 0.
  - Words, the requests the app sends (K only in a Ja's body, U only in `Authorization`, nothing before a link) and the link held until the
    app is ready (unit): `npx vitest run apps/mobile/src/screens/settings/approvalText.test.ts apps/mobile/src/state/appStore.approval.test.ts
    apps/mobile/src/ui/nativeIntent.test.ts apps/mobile/app.config.test.ts`; the client against the real server: `npx vitest run
    apps/connector/src/approvalClient.test.ts`.
- `einst-unterlagen` (web; the real move: Mac) `apps/mobile/src/screens/settings/DataSettings.tsx#DataSettings`
  - `WEBT daten` → `text: Speicherort der Unterlagen`, `radio "iCloud Drive Auf iPhone, iPad und Mac · belegt iCloud-Speicher"`,
    `radio "Auf meinem iPhone Nur auf diesem Gerät" [checked]`. `--tap "iCloud Drive"` → `radio "Auf meinem iPhone iCloud Drive
    ist aus, die Unterlagen liegen vorerst auf diesem iPhone." [checked]` (web has no iCloud). `einst-unterlagen-states` (unit
    only): `npx vitest run apps/mobile/src/screens/settings/storageText.test.ts`.
  - The Windows app's: `WEBT daten --desktop` → `text: Speicherort der Unterlagen Auf diesem PC In Dokumente › Studium Autopilot,
    zu öffnen im Explorer und mit deinen Standard-Apps`, no radio, no "iCloud" or "iPhone".
  - Android's (emulator, by hand; the build and `START` of `unterlagen.md` › Android): `START /einstellungen/daten` → under
    "Speicherort der Unterlagen" one row, the picked folder ("Documents › Studium Autopilot", "Andere Apps öffnen deine
    Unterlagen dort, …"), no "iCloud", "iPhone" or "Dateien-App" on the page. The folder lost while signed in: `adb shell mv
    '/sdcard/Documents/Studium Autopilot' /sdcard/Documents/SA-weg` (or the grant revoked), pull to refresh on Heute → the note
    "Ordner für Unterlagen fehlt. Wähl ihn in Einstellungen › Unterlagen und Daten neu.", the row in `warn` ("Die App erreicht
    den Ordner nicht mehr. …"); move it back, tap the row, pick it in the picker → the row as before, and the next refresh
    downloads again. `apps/mobile/src/screens/onboarding/folderText.ts#folderSettingRow`, `apps/mobile/src/ui/syncNote.ts#withFolderLost`;
    `npx vitest run apps/mobile/src/screens/onboarding/folderText.test.ts apps/mobile/src/ui/syncNote.test.ts apps/mobile/src/ui/labels.android.test.ts`.
- `einst-sync`, `einst-sync-states` (web: the row on the in-memory stand-in for iCloud, `--sync`; real iCloud: device)
  `apps/mobile/src/screens/settings/syncText.ts#syncDetail`, `apps/mobile/src/native/webSync.ts#webSync`
  - Without `--sync` (a binary before runtime 6) `WEBT daten` has no "Deine Daten". `WEBT daten --sync empty` → `text: Deine
    Daten`, `switch "Auf allen deinen Geräten Nicht im Demo-Modus" [disabled]` (the demo never syncs).
  - `REAL --tap "Unterlagen und Daten" --sync empty` → `switch "Auf allen deinen Geräten Über iCloud · zuletzt 14:00"
    [checked]`; `--tap "Auf allen deinen Geräten"` → `switch "Auf allen deinen Geräten Was schon in iCloud liegt, bleibt dort"`,
    unchecked. `--sync off` → `… iCloud Drive ist aus, deine Änderungen bleiben vorerst auf diesem iPhone." [checked]`, `--sync
    full` → `… iCloud-Speicher voll, deine Änderungen warten auf diesem iPhone." [checked]`, both in `warn` with the symbol
    (PNG; `icloud.slash` for off).
  - Fit: `WEB --fit --viewport iphone,ipad --sync off` with `REAL`'s steps and `--tap "Unterlagen und Daten"`, and `WEBT daten
    --fit --sync empty` → 0 failures. "Ein anderes Gerät hat eine neuere Version der App. …" (`newer-app`) has no web start:
    unit only, `npx vitest run apps/mobile/src/screens/settings/syncText.test.ts`.
  - The sync itself (two devices, offline edits, deletes, ratings and undos, a third install, iCloud off and full, the demo, a
    newer format): unit, `npx vitest run packages/core/src/sync apps/mobile/src/services/sync apps/mobile/src/state/appStore.sync.test.ts
    apps/mobile/src/state/appStore.syncEdges.test.ts`. On iCloud: the device checklist in [`docs/sync.md` › On a
    device](../../../../docs/sync.md#on-a-device).
- `einst-relay`, `einst-relay-states` (web: the in-memory stand-in for our relay with App Attest, `--relay`; the real relay,
  App Attest and the Keychain: device) `apps/mobile/src/screens/settings/RelaySettings.tsx#useRelayRows`,
  `apps/mobile/src/screens/settings/RelaySheet.tsx#RelaySheet`, `apps/mobile/src/screens/settings/RelayDevices.tsx#RelayDevices`,
  `apps/mobile/src/screens/settings/relayText.ts#relayDetail`, `apps/mobile/src/native/webRelay.ts#webRelay`
  - `RELAY` = `REAL --tap "Unterlagen und Daten"`. `RELAY --relay empty` → `button "Über unseren Server abgleichen Mit deinem PC
    und deinen anderen Geräten, Ende-zu-Ende verschlüsselt"` under "Deine Daten" (without `--sync` no iCloud row). `WEBT daten
    --relay empty` (the demo) → `button "Über unseren Server abgleichen Nicht im Demo-Modus" [disabled]`.
  - `RELAY --relay empty --tap "Über unseren Server abgleichen"` → `heading "Über unseren Server"`, the lead, "Was geht", "Wohin",
    "Wer es lesen kann", "Was nie geht", "Jedes Gerät zählt", "Beenden", `button "Zustimmen und einrichten"`, `textbox "Code von
    deinem anderen Gerät"`, `button "Zustimmen und verbinden" [disabled]`. `--relay unsupported` (no App Attest) → "Zustimmen
    und einrichten" all the same, through `open`; `--field "Code von deinem anderen Gerät" --type "k7q2m-9xh4t-3rw8b-zp6na" --tap "Zustimmen und verbinden"` `--wait 3000` →
    `switch "Über unseren Server abgleichen Über unseren Server · zuletzt 14:00 · 2 Geräte" [checked]`, `button "Deine Geräte 2 Geräte"`.
  - The Windows app's: `RELAY --desktop --relay unsupported --tap "Über unseren Server abgleichen"` → "Richte den Abgleich zuerst
    auf deinem iPhone oder iPad ein und gib hier den Code ein." in place of the lead, the consent of a device that joins ("Der
    Schlüssel kommt mit dem Code …", "Beenden" as on the iPhone), no "Zustimmen und einrichten". Joined as above, then `--tap "Deine Geräte"
    --wait 1500` → "Windows-PC Dieses Gerät", `button "iPhone Entfernen …"`, `button "Vom Server löschen"`, no "Alle Geräte
    trennen und neu verbinden". The same steps in the Windows app go through the main process (`einr-join`'s Vitest files).
  - `SETUP` = `RELAY --tap "Über unseren Server abgleichen" --scroll 4000 --tap "Zustimmen und einrichten" --wait 2500`.
    `SETUP --relay empty` → `heading "Deine Geräte"`, "Gib diesen Code auf deinem anderen Gerät ein", a code of four groups of five,
    "Gültig bis 14:10 · nur einmal gültig", `button "Neuer Code"`, "Wartet auf dein anderes Gerät", "iPhone Dieses Gerät",
    `button "Alle Geräte trennen und neu verbinden"`, `button "Vom Server löschen"`. `SETUP --relay pad --wait 7000` → "Neues
    Gerät: iPad" and `button "iPad Entfernen Heute gesehen"`.
  - The rows after it, `SETUP --tap Fertig --wait 3000`: `--relay empty` → `switch "Über unseren Server abgleichen Noch kein
    zweites Gerät. Ohne eins endet der Abgleich nach 7 Tagen." [checked]`, `button "Gerät hinzufügen"`, `button "Deine Geräte 1
    Gerät"`, with hairlines between the three (PNG); `--relay unsupported` (a space through `open`) → "… nach 24 Stunden." The
    consent's "Beenden" names both: "… mit nur einem Gerät schon nach 24 Stunden oder 7 Tagen". In `warn`: `--relay writes-paused` "Unser Server ist für heute ausgelastet,
    deine Änderungen warten bis morgen.", `paused` "Unser Server ist für heute ausgelastet.", `full` "Speicher auf dem Server
    voll.", `lone-full` "Wartet auf dein zweites Gerät", `offline` "Offline, deine Änderungen warten auf diesem iPhone.". With
    `--tap Abbrechen --wait 1000` in place of Fertig (the sheet turns to the consent once the server no longer knows the device):
    `removed` "Dieses Gerät wurde entfernt. Neu verbinden?" and `button "Neu verbinden"`, `expired` "Der Abgleich wurde beendet,
    weil kein zweites Gerät dazukam. …" and `button "Neu einrichten"`, `no-key` "Schlüssel fehlt (Gerät wiederhergestellt). Neu
    verbinden?".
  - A refused setup names its cause: `SETUP --relay <start>` (`--wait 3000`) → `gate-off` "Einrichten ist auf unserem Server
    gerade ausgeschaltet. …", `proof-refused` "Unser Server hat die Bestätigung dieses Geräts abgelehnt. …", `challenge-expired`
    "Die Bestätigung dieses Geräts hat zu lange gedauert. …", `challenge-used` "Diese Bestätigung wurde schon einmal verwendet.
    …", `open-full` "Auf unserem Server ist gerade kein Platz für einen neuen Abgleich. …", `work` "Unser Server verlangt eine
    Bestätigung, die dieses Gerät nicht leisten kann. …", `new-devices` "Gerade ist kein Platz für neue Geräte. …", `attest`
    "Apple hat dieses Gerät gerade nicht bestätigt. …"; only `attest` names Apple. Fit: each but `new-devices` and `attest`
    (unchanged) with `--fit --viewport iphone,ipad-narrow,ipad-portrait,ipad` → exit 0. Every cause on the fake's own answers,
    and that no two share a sentence: `npx vitest run apps/mobile/src/services/relay/keeper.refusals.test.ts
    apps/mobile/src/services/relay/failure.test.ts`.
  - Fit: `WEB --fit --viewport iphone,ipad` with each of `RELAY --relay empty`, `WEBT daten --relay empty`, the sheet (`--relay
    empty` and `unsupported`, and `--desktop --relay unsupported` with its rows and Deine Geräte after the join), `SETUP --relay
    pad --wait 7000` and the rows of `writes-paused`, `offline`, `lone-full`, `expired`, `no-key` → 0 failures.
  - Words of every state, the consent against the rows the sync writes: `npx vitest run
    apps/mobile/src/screens/settings/relayText.test.ts apps/mobile/src/screens/settings/relayWatch.test.ts`. The flows (set up,
    code, join, list, remove, reconnect, delete, off; expired, used and mistyped codes; a removed device; nothing in demo mode or
    before the consent; S, T and the code in no log, device value or snapshot): `npx vitest run packages/relay/src/client
    apps/mobile/src/state/appStore.relaySetup.test.ts apps/mobile/src/state/appStore.relaySetupGuards.test.ts`; the server's
    refusals, read once for every device kind: `packages/relay/src/client/answers.test.ts`. The confirm
    dialogs (Entfernen, Ausschalten, Neu verbinden, Löschen) are `Alert.alert`, which the web export doesn't show: device.
- `einst-mirror`, `einst-mirror-states` (web: the in-memory stand-in WebDAV server, `--mirror`; a real server: device, with
  Philip) `apps/mobile/src/screens/settings/MirrorSettings.tsx#MirrorSettings`, `apps/mobile/src/screens/settings/MirrorSheet.tsx#MirrorSheet`,
  `apps/mobile/src/native/webMirror.ts#createWebMirror`
  - `WEBT daten` → `text: Eigener Server`, `button "Auf eigenen Server kopieren Für deinen KI-Assistenten, etwa auf deinem VPS"`;
    `--tap "Auf eigenen Server kopieren"` → the sheet "Eigener Server": the lead, then "Was auf deinen Server geht", "Wohin",
    "Lesbar auf deinem Server", "Was nie hingeht", "Aufhören", the fields Adresse, Benutzername, Passwort, "Zustimmen und
    einschalten" and "Verbindung prüfen".
  - `MIRROR` = `WEBT daten --tap "Auf eigenen Server kopieren" --scroll 3000 --field Adresse --type "https://dav.example.org/ablage" --field Benutzername --type student --field Passwort --type app-passwort --tap "Zustimmen und einschalten" --wait 2000` (the stand-in's login, `WEB_MIRROR_LOGIN`) → the toast "Eingeschaltet. Die App kopiert
    deine Unterlagen.", `switch "Auf eigenen Server kopieren dav.example.org/ablage" [checked]`, `text: 46 Unterlagen ·
    vollständig 14:00`, `button "Verbindung prüfen"`, `button "Server ändern"`, `button "Auf dem Server löschen"`.
  - `MIRROR --mirror slow` with `--wait 8000` → `text: Kopiert … · <n> von 46 Unterlagen`. `--mirror other-device` → "Dort liegt
    die Kopie eines anderen Geräts" in `warn` and `button "Dieses Gerät übernehmen …"`. `--mirror login` and `--mirror offline`
    stay on the sheet with "Der Server lehnt Benutzername oder Passwort ab." / "Server nicht erreichbar. Prüf die Adresse, und ob
    eduVPN ihn gerade verdeckt." under the password.
  - Words of every state (unit): `npx vitest run apps/mobile/src/screens/settings/mirrorText.test.ts`. The mirror itself (off by
    default, the check before storing, blobs and manifest, nothing sent for an unchanged tree, an annotated and a deleted file,
    unreachable, another device, delete on the server, full; the address, redirect and cookie rules): unit, `npx vitest run
    apps/mobile/src/native/mirrorHttp.test.ts apps/mobile/src/state/appStore.mirror.test.ts packages/uni/src/documents/mirrorManifest.test.ts
    packages/uni/src/documents/mirrorPlan.test.ts`.
- `einst-central`, `einst-log`, `einst-log-problem` (web; "Pause", "Veraltet": web (`--central paused|stale`); background runs:
  not verified; the notice: web, `--demo edge`)
  `apps/mobile/src/screens/settings/RefreshLogSheet.tsx#RefreshLogSheet`
  - `WEBT daten` → `button "Zentrale Daten Aktuell Termine und Lehrveranstaltungen für alle · 14:00"`, `button "Im Hintergrund
    Noch nie Wann die App von selbst aktualisiert hat"`. `--tap "Zentrale Daten" --tap "Im Hintergrund"` → "Aktualisierungen",
    "ZULETZT", two rows "Von dir · 14:00" "OK", the older "<n> s · 49 Unterlagen geladen"; "Im Hintergrund" stays "Noch nie".
    `WEB --route /aktualisierungen` → one such row.
  - The Windows app's, which never refreshes in the background: `WEBT daten --desktop` → `button "Aktualisierungen 14:00 Wann und
    wie die App aktualisiert hat"` (the demo's first refresh, by the student), no "Hintergrund" in `.txt`; `--tap "Zentrale Daten"
    --tap Aktualisierungen` → the log with two rows "Von dir · 14:00" "OK". Without `--desktop` the row stays "Im Hintergrund Noch
    nie". `npx vitest run apps/mobile/src/screens/settings/refreshLogText.test.ts` (both rows' words and the run each states).
    `apps/mobile/src/screens/settings/refreshLogText.ts#refreshRowText`
  - `REAL --tap "Unterlagen und Daten" --tap "Im Hintergrund"` → two rows "Problem" "<n> s · Keine Verbindung zum Internet";
    with `--tap "Zentrale Daten"` before "Im Hintergrund", three, state "Fehler".
  - `WEB --network outside --route /aktualisierungen` → "Von dir · 14:00" "Problem" "<n> s · 48 Unterlagen geladen · ILIAS und Alma
    nur mit eduVPN erreichbar" (`apps/mobile/src/ui/labels.ts#refreshProblemText`: only the services that run found closed).
  - The central data's notice in place of the row's detail (`apps/mobile/src/screens/settings/DataSettings.tsx#DataSettings`):
    `node scripts/web-shot.mjs --demo edge --date 2026-11-16 --time 14:00 --viewport iphone --route /einstellungen/daten --expect-aria 'button "Zentrale Daten Aktuell ILIAS zeigt Kurstermine seit dem Update anders an: Einzelne Termine können fehlen, ein Fix kommt."' --name
    <run>` → exit 0; without `--demo edge` exit 1 (the normal demo's detail "Termine und Lehrveranstaltungen für alle · 14:00").
  - "Pause" (`apps/mobile/src/services/central.ts#centralStatus`; the scenario applies once the demo synced, so a pull brings it,
    and Einstellungen › Daten has no pull of its own): `node scripts/web-shot.mjs --central paused --date 2026-11-16 --time 14:00
    --viewport iphone --pull --expect "Zentrale Termine sind gerade angehalten. Du siehst den letzten Stand." --link
    /einstellungen/daten --expect-aria 'button "Zentrale Daten Pause Termine und Lehrveranstaltungen für alle · 14:00"' --name
    <run>` → exit 0; without `--central paused` exit 1 (the sentence is missing, the row says "Aktuell").
  - "Veraltet": `node scripts/web-shot.mjs --central stale --date 2026-11-16 --time 14:00 --viewport iphone --pull --link
    /einstellungen/daten --expect-aria 'button "Zentrale Daten Veraltet Termine und Lehrveranstaltungen für alle · 14:00"' --name
    <run>` → exit 0 (the last read's time stays; no refresh problem: `npx vitest run apps/mobile/src/state/appStore.scenarios.test.ts`);
    without `--central stale` exit 1 ("Aktuell").
- `einst-log-empty` "Noch keine Aktualisierung." (a new install before its first refresh ends; no harness shows it): unit, `npx
  vitest run apps/mobile/src/screens/settings/refreshLogText.test.ts`. `apps/mobile/src/screens/settings/refreshLogText.ts#emptyLogText`
- `einst-notifications`, `einst-notifications-switches` (web; "undetermined": unit; Mac below) — `notifications.md`
  `apps/mobile/src/screens/settings/NotificationSettings.tsx#NotificationSettings`
  - `WEBT mitteilungen` → `button "Mitteilungen erlauben Aus In den iOS-Einstellungen ausgeschaltet"`, then `switch "Ausfälle
    und Raumänderungen …" [checked] [disabled]` and `switch "Änderungen in ILIAS …" [checked] [disabled]` (greyed under the
    switch that blocks them). `--tap "Mitteilungen erlauben"` → `# opened: app-settings:`.
  - The Windows app's: `WEBT mitteilungen --desktop` → `text: Mitteilungen erlauben Aus Gibt es in der Windows-App noch nicht`
    (no button, nothing opens), and `switch "Neue Unterlagen Nach einer Aktualisierung" [checked] [disabled]` (iOS: "… im
    Hintergrund"). `npx vitest run apps/mobile/src/screens/settings/notificationText.test.ts`.
    `apps/mobile/src/screens/settings/notificationText.ts#deniedText`, `apps/mobile/src/screens/settings/notificationText.ts#newDocumentsDetail`
  - `WEBT mitteilungen --notifications granted` → the three switches `[checked]`, none `[disabled]`; `--role switch --tap
    "Ausfälle und Raumänderungen"` → only that one off; `--role switch --tap "Mitteilungen erlauben"` → off, the two
    `[checked] [disabled]`. `npx vitest run apps/mobile/src/state/appStore.actions.test.ts`.
- `einst-appearance`, `einst-obsidian` (web; Mac for the repaint) `apps/mobile/src/screens/settings/AppearancePicker.tsx#AppearancePicker`
  - `WEBT darstellung --tap Dunkel` → `radio "Dunkel" [checked]`, PNG accent frame (the page stays light on web: `--dark` shows
    dark).
  - `WEBT darstellung --tap "Farben wie das App-Symbol"` → `switch "Farben wie das App-Symbol Kobaltblau statt Obsidians
    Elfenbein" [checked]`; PNG cool paper and cobalt (the app's own set); twice → not checked, ivory again. Plus `--tap Zurück`
    → the list in cobalt; plus `--tap "Seiten und Einstellungen" --tap-exact Heute` → Heute in cobalt.
  - The default and kept choices (unit): `npx vitest run apps/mobile/src/data/db.test.ts apps/mobile/src/state/appStore.widgets.test.ts`
    (a device without a stored choice loads the Obsidian set; a stored "app" or "obsidian" stays, also through a reset).
- `einst-desktop-size` (the Windows app; unit) Darstellung › Größe, the window's zoom, in the Windows app only (not in the
  harness: it needs the window). `apps/mobile/src/screens/settings/ZoomRow.tsx#ZoomRow`, `apps/desktop/src/main/zoom.ts#zoomKey`,
  `apps/desktop/src/main/zoom.ts#zoomStep`
  - `npm run smoke -w apps/desktop` → `smoke: Größe: Strg + Plus → 1.1, Größer → 1.25, Strg + 0 → 1`.
  - `npx vitest run apps/desktop/src/main/zoom.test.ts apps/desktop/src/main/ipc.test.ts apps/mobile/src/native/desktopPlatform.test.ts`
    (80 % to 200 %, the keys on both keyboards and the number pad, not AltGr; the channel takes nothing else; none on iOS).
- `einst-system-appearance` (unit; Mac or device for the bar and the keyboard) `apps/mobile/src/ui/systemAppearance.ts#statusBarStyle`,
  `apps/mobile/src/ui/systemAppearance.ts#windowColorScheme`, `apps/mobile/src/ui/stackOptions.ts#rootStackOptions`
  - Darstellung reaches what iOS draws: the windows (`Appearance.setColorScheme`: sheets, menus, pickers, alerts), every
    screen's status bar (`statusBarStyle` in the root stack's options) and the keyboard (`TextField`, `SearchField`). `npx
    vitest run apps/mobile/src/ui/systemAppearance.test.ts apps/mobile/src/ui/stackOptions.test.ts` (each Darstellung ×
    device appearance × colour set, and each look's root screens: the bar stands out from the page). The web has no status
    bar and no keyboard.
- `einst-about`, `einst-privacy` (web; Safari: device) `apps/mobile/src/screens/settings/AboutSettings.tsx#AboutSettings`
  - `WEBT ueber` → `text: Version 1.0.5 · Demo Stand der Installation`, `button "Fehlt etwas? Ein Wunsch an den Entwickler, ohne
    deinen Namen"`, `button "Datenschutz Was mit deinen Daten geschieht"`, `button "Lizenzen MIT Für die App und ihre
    Open-Source-Teile"`. `REAL --tap "Über die App"` → no "· Demo".
  - `WEBT ueber --tap Datenschutz` → `# opened: https://studium-autopilot.github.io/datenschutz/`.
  - "Update vom …" is device-only (web always "Stand der Installation"): `npx vitest run apps/mobile/src/screens/settings/updateText.test.ts`.
- `einst-licenses` (web) `apps/mobile/src/screens/settings/LicensesSheet.tsx#LicensesSheet`
  - `WEB --route /lizenzen` → "Studium Autopilot" "MIT" first, "@babel/runtime" "7.29.13" "MIT", 95 rows (the entries of
    `apps/mobile/assets/licenses.json` but the two marked `windows`), no "Electron". `--tap "@babel/runtime"` → "MIT License",
    "Copyright (c) 2014-present Sebastian McKenzie and other contributors"; twice → `.after.txt` equals `.txt`.
  - The Windows app's own (`apps/mobile/src/screens/settings/licenceList.ts#shownLicences`): `WEB --route /lizenzen --desktop` →
    also "Electron" "45.3.2" "MIT" and "Chromium" "156.0.8078.100" "BSD-3-Clause" (the Chromium Electron is built on, from
    its DEPS, `scripts/licenses.mjs`). `npx vitest run apps/mobile/src/screens/settings/licenceList.test.ts`.
- `einst-wunsch` (web up to the filled form) `apps/mobile/src/screens/settings/SuggestionSheet.tsx#SuggestionSheet`,
  `packages/core/src/suggestion.ts#SUGGESTION_LIMITS`
  - Not in the Windows app (`apps/mobile/src/screens/settings/suggestionText.ts#offersSuggestions`): `WEBT ueber --desktop
    --expect-not "Fehlt etwas?"`, `WEB --route /quellen --desktop --expect-not "Quelle fehlt?"` → exit 0; without `--desktop` the
    row and the button are there.
  - `WEBT ueber --tap "Fehlt etwas?" --type "Testtext, nicht senden"` → `tab "Funktion" [selected]`, `textbox "Was fehlt dir?":
    Testtext, nicht senden`, `textbox "Studiengang": B.Sc. Economics and Business Administration`, footer "Geht ohne deinen Namen an den Entwickler. …",
    Senden enabled (`WEB --route /wunsch`: `[disabled]`).
  - `WEB --route /wunsch --tap Quelle` (= `WEBT quellen --tap "Quelle fehlt?"` = `/wunsch?kind=source`) → `button "Gruppe
    Andere"`, radios Instagram · Website · Newsletter · Andere, "Link oder Name". `WEB --route "/wunsch?kind=source" --type
    "instagram.com/beispiel"` → `[disabled]`; with `--tap Instagram` first → `radio "Instagram" [checked]`, enabled. `--tap
    Gruppe` → 24 options, `option "Andere" [selected]`; plus `--tap "Freie Fachschaft"` → `button "Gruppe Freie Fachschaft"`.
  - `WEB --route /studiengang --tap "Studiengang fehlt?"` → "Welcher Studiengang fehlt?" empty, "Anmerkung", no programme
    field, `[disabled]`; `--type "M.Sc. Finance"` → enabled.
  - `WEB --route /wunsch --field "Was fehlt dir?" --type "Notiz A" --role tab --tap Studiengang --field "Welcher Studiengang
    fehlt?" --type "M.Sc. Finance" --role tab --tap Funktion` → `textbox "Was fehlt dir?": Notiz A`, programme kept; back on
    Studiengang → `textbox "Welcher Studiengang fehlt?": M.Sc. Finance`, `textbox "Anmerkung": Notiz A`.
  - `WEB --route "/wunsch?kind=feature" --type "$(printf 'a%.0s' {1..501})"` (Bash) → "Höchstens 500 Zeichen, jetzt 501.",
    `[disabled]`.
  - `einst-wunsch-send` (not verified on purpose: a real server receives it) unit: `npx vitest run
    apps/mobile/src/state/appStore.programme.test.ts apps/mobile/src/screens/settings/suggestionText.test.ts
    packages/core/src/suggestion.test.ts`.
- `einst-sheet-bar-fit` (web; Mac for SF Pro) a sheet's bar at every width and text size: the title stays between the buttons only
  where its words fill no more than the row's two lines, else it takes lines of its own under them, as many as it needs; never
  "…". "Quellen und Interessen" beside "Fertig" at twice the size goes under on phones up to 411 pt, though "Interessen" alone
  fits between the buttons from 387 pt. The words are counted as `Txt` draws them: a module code and the word it is bound to are
  one ("E210 Mikro II" at twice the size on a 393 pt phone goes under; counted apart, "E210 Mikro" pushed "Fertig" out of the
  window). The title is the sheet's heading (`heading "…"` on the web; VoiceOver's headings rotor), read after the buttons where
  it stands under them. `apps/mobile/src/ui/sheetBarLayout.ts#titleLines`, `apps/mobile/src/ui/sheetBarLayout.ts#titleWords`,
  `apps/mobile/src/ui/sheetBarLayout.ts#sheetBarLayout`, `apps/mobile/src/ui/SheetBar.tsx#SheetBar`
  - Each line below runs as `node scripts/web-shot.mjs --fit --name <run>` with its flags and `--viewport
    iphone,ipad-narrow,ipad-portrait,ipad` where it names none, then again with `--demo worst`, and each reads exit 0, no `new`
    line in `fit.txt`. The failures of the page under a sheet are in `scripts/fit-baseline.json` under the run's own key (route,
    demo, viewport, day, time and taps), so a bar's label or title failing shows as `new` (a finding is its text, size and
    kind: the same text failing in the page at those widths stands for both).
  - `--route /quellen` → exit 0, no failure (with the longest word alone it was `new w 387-399 ×2 cut: Quellen und Interessen »
    Interessen`, the same at ×3.12, and 388–396 on the narrow iPad).
  - `--route "/modulstatus?code=B220"`, `--route "/modulstatus?code=E210"` → exit 0, no `new` (the page's row "Haupttermin"
    known). With the code counted apart it was `overflow: Fertig » Fertig` at 383–438 pt ×2 and ×3.12 and 320–340 pt ×1.35
    (B220), 320–362 pt ×2 and ×3.12 (E210), on the iPhone and the narrow iPad.
  - `--route "/gruppe?kurs=WS%202026%2F27%7CB180%7Ctutorial"` ("Jahresabschluss Tutorium", the demo's one course with groups)
    → exit 0, no `new` (a group's line "Kupferbau, Hörsaal 23 ·" known).
  - `--route /termine --tap Filter` (the Filter sheet "Themen und Gruppen") → exit 0, no `new` (the Termine page under the sheet
    known). With the longest word alone it was `cut: Themen und Gruppen » Gruppen` at 358–404 pt ×2 and ×3.12 and 320–323 pt
    ×1.35.
  - `--route /lernplan --viewport iphone --tap "Noch diese Woche" --tap "IV Bilanz"` (the chapter sheet, `--date 2026-11-16` by
    default) → exit 0, no `new` (the Lernplan rows under the sheet known). With the longest word alone it was `cut: IV Bilanz:
    Darstellung der Vermögenslage » Vermögenslage` at 320–355 pt ×1, 364–413 pt ×1.35, 320–359 pt ×2 and ×3.12.
  - `--route /termin-neu` (`neu-bar-fit`), `--route /karte`, `--route "/kapitel?code=B180"` → exit 0, no failure.
  - `--route` each of `/mail-neu`, `/sitzung`, `/zielnote`, `/vorname`, `/wunsch`, `/studiengang`, `/uni-login`, `/import`,
    `/aktualisierungen`, `/eigener-server`, `/ki-assistent`, `/ki-stapel`, `/urlaubssemester` → exit 0, no failure each;
    `/lizenzen` → exit 0, no `new` (the list's package names known, "@react-native/virtualized-lists"). A bare `/modulstatus`
    ("Status") or `/gruppe` ("Deine Gruppe") shows no module's title: the lines above give them one.
  - Heading: `node scripts/web-shot.mjs --route /quellen --viewport iphone --text-scale 2 --name <run>` → `.aria.txt` reads
    `button "Fertig"`, then `heading "Quellen und Interessen" [level=1]` (it read `text: Quellen und Interessen Themen`, the
    title run into the page's first line). At the default size, every sheet's title is `heading "…" [level=1]` where it was
    `text: …`, and the screenshots are the same bytes.
  - Unit: `npx vitest run apps/mobile/src/ui/sheetBarLayout.test.ts` ("Quellen und Interessen" at twice the size under on 387,
    393 and 399 pt phones, where its longest word fits between the ends, and in the row on an iPad's sheet; "E210 Mikro II" at
    twice the size on a 393 pt phone and "B220 Marketing" at the default size on a 320 pt phone under, the code and its word
    one; `titleLines` fills a line while the next word fits).
- `einst-entry` (web)
  - `WEB --route <r> --tap Fertig` for `/urlaubssemester /studiengang /quellen /uni-login /aktualisierungen /lizenzen`, `--tap
    Abbrechen` for `/vorname /zielnote /wunsch` → `heading "Guten Tag" [level=1]`.
  - `WEB --tap "Seiten und Einstellungen" --tap-exact Einstellungen` → `heading "Einstellungen" [level=1]`.
  - `WEB --route /studium --role button --tap "Zielnote 2,0"` → the Zielnote sheet.
  - `WEB --no-demo --tap "Los geht" --tap Weiter --tap Weiter --tap Weiter --tap Weiter --tap Weiter --tap Später --tap "Seiten
    und Einstellungen" --tap-exact Termine --tap "Uni-Login eintragen"` → the form (`textbox "Benutzername"`).
- Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.
  - `RUN --routes "liste=/einstellungen,angaben=/einstellungen/angaben,quellen=/einstellungen/quellen::scroll" --name einst-page`
    → iPhone: the list on one screen, symbols in the line style, Zurück on the topics; iPad: the sidebar beside the topic, the
    card to the bottom margin, nothing cut, footnote clear of ≡.
  - `RUN --devices "iPhone 18 Pro" --routes "beginn=/einstellungen/angaben::tap=Studienbeginn,variante=/einstellungen/angaben::tap=Variante"
    --name einst-menus` → native menus with the current choice ticked.
  - `RUN --devices "iPhone 18 Pro" --routes "vorname=/vorname,urlaub=/urlaubssemester,ziel=/zielnote,quellen=/quellen,log=/aktualisierungen,lizenzen=/lizenzen,wunsch=/wunsch"
    --name einst-sheets` → native sheets with grabber, ticks visible.
  - `RUN --devices "iPhone 18 Pro" --routes "dunkel=/einstellungen/darstellung::tap=Dunkel" --name einst-dunkel` → dark page
    (else `--set 'appearance="dark"'`).
  - `RUN --appearance dark --set 'appearance="light"' --routes "heute=/,vorname=/vorname" --name einst-bar-hell` → ivory page,
    dark status bar text, light sheet; `RUN --appearance light --set 'appearance="dark"' --routes "heute=/" --name
    einst-bar-dunkel` → dark page, light status bar text.
  - `RUN --devices "iPhone 18 Pro" --routes "abmelden=/uni-login::tap=Abmelden" --name einst-abmelden` → native alert; last.
  - `RUN --devices "iPhone 18 Pro" --routes "mitteilungen=/einstellungen/mitteilungen" --name einst-mitteilungen` → switch off,
    the two change switches greyed (not asked yet).
  - `RUN --text-size extra-extra-extra-large --routes "liste=/einstellungen,angaben=/einstellungen/angaben::scroll" --name
    einst-xxxl` → state words under titles, nothing cut; the iPad's sidebar wider.

## Gotchas

- First match wins: on the list `--tap Mitteilungen` is the topic; on `/einstellungen/uni-login` tap the account row with its
  state ("demo Verbunden", signed out "Uni-Login Eintragen"): `--tap Uni-Login` there hits the page's heading; on `/studium` use
  `--role button` for "Zielnote 2,0"; in ≡ `--tap-exact Einstellungen`.
- A group's row and its circle: `--tap "<Name>, Website"` (the row's name starts with the group's and goes on with its
  channels) folds it out; `--tap "<Name> folgen"` follows. `--tap "<Name>"` alone may hit either.
- A sheet opened with `--route` closes onto Heute; start from `/einstellungen/<thema>` to test the return. The web `ipad`
  viewport still says "Auf meinem iPhone".
- "Verbunden." after the demo sign-in is a toast heavy work eats into (README › Driving conventions): the first refresh blocks
  the page about 3 s, so the toast is visible about 1.2–1.6 s and `.after.*` catches it by about 0.3 s.
