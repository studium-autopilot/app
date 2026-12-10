# Unterlagen aus ILIAS

The student's ILIAS files in ILIAS's own folder tree, with what is new. No page of its own: "Neue Unterlagen"
(`/unterlagen/neu`), the folder screen (`/unterlagen/<folderId>`), the pages behind a module's rows (`/unterlagen/sitzungen`,
`/unterlagen/weiteres`, `/unterlagen/eigene/<code>`), and most of it on Studium's module page (`/studium/<code>`; its Kursseite
on Modulinfo, `/studium/info/<code>`). Opening (QuickLook) and sharing are native; web records which files.
Behaviour: [`docs/screens.md` › Unterlagen aus ILIAS](../../../../docs/screens.md#unterlagen-aus-ilias), files and sync
[`docs/documents.md`](../../../../docs/documents.md).

## How to get to it (user POV)

- Heute › "n neue Unterlagen". ≡ › Studium › a module (its Unterlagen) › a folder or session row › a file (QuickLook). Studium ›
  "Weitere Kurse und Gruppen in ILIAS" › a course. Studium's search field › the "Unterlagen" hits.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00 --name <run>` (Monday; S100 and B290 meet on Mondays). The
demo's first refresh has run when the page is ready (B180's new version, S100's edited Kursseite, "Probe-Zwischentest"). Demo
ids: S100 `5310111` Vorlesungsfolien, `5310121` Übungsblätter (`5310122` Lösungen), `5310140` Altklausuren, `5310160`
Tutorien; `course:5310700` Studienfachberatung; sessions only from the module page.

- `unterlagen-new-list`, `unterlagen-new-from-heute`, `unterlagen-rows` (web; Mac for fit) `apps/mobile/src/screens/documents/NewDocumentsScreen.tsx#NewDocumentsScreen`,
  `apps/mobile/src/screens/documents/FileRowView.tsx#FileRowView`, `packages/uni/src/documents/queries.ts#documentsView`
  - `WEB --route /unterlagen/neu` → "Neue Unterlagen", "Auswählen", "6 neu · 1 neue Fassung · 5 Kurse", "Alle als gelesen
    markieren"; groups "B180 JAHRESABSCHLUSS · 1 NEUE FASSUNG" ("Folien Kapitel III – Der Jahresabschluss" "neue Fassung · So
    15.11." "Fassung 2"), "S100 MATHE · 2 NEU" ("Folien Kapitel 3 – Optimierung univariater
    Funktionen", "Folien Sitzung 6" "neu · Mo 16.11."), "E230 MAKRO II · 2 NEU" ("Reading List" "neu",
    "Course Outline"), "E210 MIKRO II · 1 NEU" ("Slides Chapter 3 – Market Power"), "B290 GLOBAL STRATEGY · 1 NEU"
    ("Folien Session 6"). iPad rows one line each. Grep "B180" (a joiner sits in the caps label).
  - `WEB --viewport iphone --tap "neue Unterlagen"` (route `/`) → `iphone.after.txt` starts "Neue Unterlagen", "Auswählen", "6
    neu · 1 neue Fassung · 5 Kurse".
- `unterlagen-new-course` (web) one course's new files by folder, from "Alle n neuen Unterlagen" on its module page or
  folder. `apps/mobile/src/screens/documents/newFiles.ts#newFilesByFolder`, `apps/mobile/src/screens/documents/newFiles.ts#readingFirst`,
  `apps/mobile/src/screens/documents/newFiles.ts#newsFileRows`
  - `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00 --viewport iphone --route /studium/S110 --tap "neuen Unterlagen"` (or `--route
    "/unterlagen/neu?ordner=module:S110"`) → heading "Neue Unterlagen", "Auswählen", `link "S110 Datenanalyse, Modulseite
    öffnen"`, "28 neu" (the number its row on the module page says, "Alle 28 neuen Unterlagen"), "Alle als gelesen
    markieren"; first, without a head, the three in the course itself ("ExplorativeDatenanalyseFragen" "neu · So 29.11."
    before the R and CSV files), then one card per folder headed by the folder's own row (no caps label): "Übungsblätter" "6
    neu · 17 Unterlagen" ("Übungsblatt 07", "Daten zu Übungsblatt 07" "CSV", "Übungsblatt 06", "Daten zu Übungsblatt 06",
    "Lösung Übungsblatt 05", "Lösung Übungsblatt 04": a sheet's files together, the newest sheet first; each sheet's folder is
    shown by its files on the folder's page, so it has no card of its own), "Videos zum Herunterladen" "11 neu · 29 Unterlagen"
    ("Video_22_…" "neu · Mo 30.11. · MP4" first, down to "Video_12_…"; the folder below "Lehrvideos (sind auch in den Folien
    verlinkt)" that holds the videos, a row on that folder's page), "R Lab 5" "8 neu · 8 Unterlagen" (the new folder below
    "Codes/Skripte/Daten/Aufzeichnungen aus dem Data Science Lab", a row on that folder's page and tinted in the module page's tree; no card
    "Codes/Skripte/…", which has no other new file) ("Übungsblätter" first: a folder with something to read stands before those
    with recordings, data and code alone, which keep ILIAS's order, a subfolder after its parent). `… --tap Übungsblätter` → the folder screen "Übungsblätter". `--route "/unterlagen/neu?ordner=module:S110" --tap "Alle als gelesen"` → "Keine neuen Unterlagen."; `--tap "S110
    Datenanalyse"` → the module page.
  - Unit: `npx vitest run apps/mobile/src/screens/documents/newFiles.test.ts`.
- `unterlagen-new-select`, `unterlagen-new-all-seen` (web; the share sheet: Mac) `apps/mobile/src/screens/documents/SelectionBar.tsx#SelectionBar`
  - `WEB --route /unterlagen/neu --tap Auswählen --tap "Reading List" --tap "Course Outline"` → "Fertig", "2 ausgewählt",
    "Teilen", "Als gelesen markieren"; `checkbox "Auswählen"` in all 7 rows, the two `[pressed]` with `[checked]`. Without the
    row taps: "Unterlagen antippen"; with `--desktop` (the Windows app's) "Unterlagen auswählen"
    (`apps/mobile/src/screens/documents/selectionText.ts#selectionLine`, `npx vitest run
    apps/mobile/src/screens/documents/selectionText.test.ts`).
  - Plus `--tap Teilen` (iPhone) → `# shared: E230 Reading List.pdf, E230 Course Outline.pdf`. Plus `--tap "Als gelesen
    markieren"` instead → both rows and "E230 MAKRO II" gone, "Unterlagen antippen", toast "2 als gelesen markiert.".
  - `WEB --route /unterlagen/neu --tap "Alle als gelesen"` → "Neue Unterlagen", "Keine neuen Unterlagen.", no Auswählen.
- `unterlagen-file-open` (web for which file and that it loses "neu"; Mac for QuickLook) `apps/mobile/src/screens/documents/useFileActions.ts#useFileActions`
  - `WEB --viewport iphone --route /unterlagen/neu --tap "Reading List"` → `# opened document: E230 Reading List.pdf`, "5 neu ·
    1 neue Fassung · 5 Kurse", "E230 MAKRO II · 1 NEU" with "Course Outline" alone.
  - `WEB --route /unterlagen/5310111 --tap "Kapitel 3"` → `# opened document: S100 Folien Kapitel 3 – Optimierung univariater
    Funktionen.pdf`, its meta "So 15.11." without "neu ·".
  - Unit (a file gone, one nothing shows, a tap while another viewer opens keep "neu"): `npx vitest run
    apps/mobile/src/screens/documents/useFileActions.test.ts apps/mobile/src/ui/openDocument.test.ts`.
- `unterlagen-file-menu` (web; the native sheet's look: device) long press
  - `WEB --viewport iphone --route /unterlagen/neu --long-press "Reading List"` → `dialog "E230 Reading List"` with Teilen, Als
    gelesen markieren, In ILIAS öffnen, Abbrechen. Then `--tap "In ILIAS öffnen"` → `# opened:
    https://ovidius.uni-tuebingen.de/goto.php/copa/5310410` (the content page the file lies in); `--tap Teilen` → `# shared:
    E230 Reading List.pdf`; `--tap "Als gelesen markieren"` → "E230 MAKRO II · 1 NEU", toast "Als gelesen markiert.";
    `--tap Abbrechen` → unchanged.
  - `WEB --viewport iphone --route /unterlagen/5310111 --long-press "neu · So"` (iPad: `--long-press "Kapitel 3"`) → `dialog "S100
    Folien Kapitel 3 – Optimierung univariater Funktionen"` with "PDF · 4 Seiten · 3 KB" under the title (what the row leaves
    out, `apps/mobile/src/screens/documents/folderText.ts#fileDetails`); its "In ILIAS öffnen" gives the folder's own address.
- `unterlagen-folder`, `unterlagen-folder-select` (web) `apps/mobile/src/screens/documents/FolderScreen.tsx#FolderScreen`,
  `apps/mobile/src/screens/documents/FolderByKind.tsx#FolderByKind`
  - `WEB --route /unterlagen/5310111` → heading "Vorlesungsfolien", `button "In ILIAS öffnen"`, `button "Auswählen"`, `link
    "S100 Mathe, Modulseite öffnen"`, three files, the third "… neu · So 15.11." (no type, pages or size on a row), no group label
    (files alone); iPhone `.txt` "Di 20.10." first. `--tap "S100 Mathe"` → the module page; `--tap "In ILIAS öffnen"` → `# opened:
    https://ovidius.uni-tuebingen.de/ilias.php?baseClass=ilrepositorygui&ref_id=5310111`.
  - `WEB --route /unterlagen/5310111 --tap Auswählen --tap "Kapitel 3" --tap "Als gelesen markieren"` → "Fertig", "Unterlagen
    antippen", the row without "neu", toast "Als gelesen markiert."; with `--tap Teilen` last (iPhone) → `# shared: S100 Folien
    Kapitel 3 – Optimierung univariater Funktionen.pdf`.
- `unterlagen-solutions-last` (web) `apps/mobile/src/screens/documents/folderLayout.ts#solutionsLast`
  - `WEB --route /unterlagen/5310121` → "Übungsblatt 1" … "4", then "LÖSUNGEN", "Lösung Übungsblatt 1" … "3". `/unterlagen/5310140`
    → "Altklausur WS 2024/25", "Altklausur WS 2024/25 – Lösungsskizze".
- `unterlagen-course-top` (web) `WEB --route /unterlagen/course:5310700` (or `--route /studium --tap "Studienfachberatung
  Wirtschaftswissenschaft 2"`) → heading "Studienfachberatung Wirtschaftswissenschaft", "Sprechstunden finden Sie auf der Website
  der Fakultät.", "Leitfaden Prüfungsanmeldung", "Studienverlaufsplan Economics", "Fr 02.10.".
- `unterlagen-session-page`, `unterlagen-folder-empty` (web) `apps/mobile/src/screens/documents/folderText.ts#sessionPageTitle`
  - `WEB --viewport ipad --route /studium/S100 --tap "Sitzung 6 ·"` (the lead card's way in; in the iPhone's tree the row opens in
    place) → heading "Optimierung univariater Funktionen", `link "S100 Mathe · Sitzung
    6 · Mo 16.11. · 10:15–11:45 · Kupferbau, Hörsaal 21, Modulseite öffnen"`, "Folien Sitzung 6" "neu" "Mo 16.11.". `--viewport iphone --route /studium/B290 --tap "Session 6 ·"` → "Global Value Chains", "B290 Global Strategy
    · Session 6 · Mo 16.11. · 14:15–15:45 · Brechtbau, Raum 037, …".
  - `WEB --viewport iphone --route /studium/S100 --tap "Alle 6 Sitzungen" --tap "Sitzung 7, Multivariate"` → "Multivariate Funktionen", "In ILIAS öffnen", "S100
    Mathe · Sitzung 7 · Mo 23.11. · 10:15–11:45 · Kupferbau, Hörsaal 21, …", "Dieser Ordner ist leer.", no Auswählen.
- `unterlagen-places`, `unterlagen-items`, `unterlagen-rare` (web; Safari: device) `apps/mobile/src/screens/documents/RareRows.tsx#useRareRows`,
  `apps/mobile/src/screens/documents/EntryRows.tsx#ItemRow`
  - `WEB --route /unterlagen/5310160` → one list without labels: "Tutorium Gruppe 2" "2 Unterlagen" "Mittwoch, 14:15 - 15:45
    Uhr, Seminarraum E 02", then the row "Weiteres" "2 Gruppen"; `--tap Weiteres` → the page "Weiteres"
    (`apps/mobile/src/screens/documents/RareScreen.tsx#RareScreen`), "S100 Mathe · Tutorien", "Tutorium Gruppe 1" "Gruppe"
    "Dienstag, 16:15 - 17:45 Uhr, Alte Physik, Raum 0.12", "Tutorium Gruppe 3" "Gruppe" "Freitag, 08:15 - 09:45 Uhr,
    Kupferbau, Raum 21" (one kind: no caps label, the kind in each row); then `--tap
    "Tutorium Gruppe 1"` (iPhone) → `# opened: https://ovidius.uni-tuebingen.de/goto.php/grp/5310161`.
  - `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00 --viewport iphone --route /studium/S110` → the list's last rows "Eigene
    Dateien" "60 Dateien", "Weiteres" "5 Gruppen · Forum · 1 Ordner ohne Unterlagen · 1 Datei nicht mehr in ILIAS" (the line
    under the title), and no row "Tutorium 5: Donnerstag …" among the folders (it holds a line of text and nothing to open,
    `apps/mobile/src/screens/documents/folderLayout.ts#emptyFolder`) and no "Tutorium Gruppe" on the page; `--tap
    Weiteres` (or `--route "/unterlagen/weiteres?ordner=module:S110"`) → heading "Weiteres", `link "S110 Datenanalyse,
    Modulseite öffnen"`, then "GRUPPEN" "Tutorium Gruppe 1" "Montag, 16:15 - 17:45 Uhr" … "Tutorium Gruppe 5" (no "Gruppe"
    in a row under that label), "FORUM" "Diskussionsforum", "ORDNER OHNE UNTERLAGEN" "Tutorium 5: Donnerstag 08:00 - 10:00
    c.t., Hörsaal 23 (Kupferbau)", "NICHT MEHR IN ILIAS" "Explorative_Datenanalyse_Fragen" "nicht mehr in ILIAS · Di 10.11."
    "Fragen 1 bis 5"; `--route "/unterlagen/weiteres?ordner=module:S110" --tap "Tutorium 5"` → the folder's screen, "Dieser
    Ordner ist leer."; `… --tap "S110 Datenanalyse"` → the module page. Unit (what goes there, its line): `npx vitest run apps/mobile/src/screens/documents/folderKinds.test.ts
    apps/mobile/src/screens/documents/folderText.test.ts`.
  - `WEB --viewport iphone --route /studium/S100 --tap Probe-Zwischentest` → `# opened:
    https://ovidius.uni-tuebingen.de/ilias.php?baseClass=ilLinkResourceHandlerGUI&ref_id=5310151&cmd=calldirectlink`, the row now
    "Link" without "neu ·".
- `unterlagen-folder-missing`, `unterlagen-module-redirect`, `unterlagen-legacy-link` (web; the system link handler: device)
  `apps/mobile/src/ui/pages.ts#replacedPath`
  - `WEB --route /unterlagen/999` → "Ordner", "Diesen Ordner gibt es in ILIAS nicht mehr.".
  - `WEB --viewport iphone --route /unterlagen/module:S100` → the module page, "S100 Mathe", "Kursseite" (the launch rewrite, not
    `FolderScreen`'s fallback redirect).
  - `WEB --viewport iphone --route /unterlagen` → `.txt` starts "Studium"; `--route "/unterlagen/kursseite?folder=course:5310700"`
    → heading "Studienfachberatung Wirtschaftswissenschaft". Unit: `npx vitest run apps/mobile/src/ui/pages.test.ts`.
- `unterlagen-tree`, `unterlagen-tree-news`, `unterlagen-coursepage` (web; Mac for colours) the module page's Unterlagen as
  ILIAS's folder tree (Philip, 06.12.). `apps/mobile/src/screens/documents/ModuleIlias.tsx#ModuleFiles`,
  `apps/mobile/src/screens/documents/ModuleTree.tsx#ModuleTree`, `apps/mobile/src/screens/documents/treeModel.ts#flattenTree`,
  `apps/mobile/src/screens/documents/treeModel.ts#autoOpen`, `apps/mobile/src/screens/documents/treeChildren.ts#treeChildren`,
  `apps/mobile/src/screens/documents/TreeRows.tsx#TreeLine`, `apps/mobile/src/screens/documents/TreePage.tsx#TreePage`,
  `apps/mobile/src/screens/documents/SessionsScreen.tsx#SessionsScreen`, `apps/mobile/src/screens/documents/PageSections.tsx#PageSections`
  - `WEB --viewport iphone --route /studium/S100` → no list "Neu und geändert" and no caps label in the Unterlagen; one list:
    first "Kursseite" "Text geändert · Mo 16.11." "Die Vorlesung ist ab sofort im Hörsaal 21." (the changed sentence, new words
    marked), then ILIAS's order: "Vorlesungsfolien" "1 neu · 3 Unterlagen" open by itself, its files one level in, "Folien
    Kapitel 3 – Optimierung univariater Funktionen" "neu · So 15.11."; "Formelsammlung" "Sa 17.10."; "Sitzungen" "1 neu · 6
    Sitzungen" open by itself to "Sitzung 6 · Optimierung univariater Funktionen" "1 neu · Mo 16.11. · 10:15–11:45 · 1
    Unterlage" (open, "Folien Sitzung 6" "neu · Mo 16.11." in it) and `button "Alle 6 Sitzungen"`; "Übungsblätter" "7
    Unterlagen" closed; "Abgabe Übungsblatt 4" "Übung · Abgabetermin: Mi 18.11., 12:00"
    (`apps/mobile/src/screens/documents/iliasDates.ts#iliasDates`: ILIAS wrote "18. Nov 2026, 12:00"), "Tutorien",
    "Altklausuren", "Probe-Zwischentest" "neu · Link", "Fragen zur Vorlesung" "Forum" (one place alone: its own row, no
    "Weiteres"); no row "Alle … neuen Unterlagen" (every new file is in sight). PNG (light and `--dark`): the rows with
    something new on the soft `info` tint, the opened folders' rows moved in by a step with a thin guide line, a disclosure
    in front of each folder, "Sitzungen" and "Kursseite"; iPad PNG: the tree in the right, wider column, each row one line
    with its date at the right. `--tap "Vorlesungsfolien, Ordner, zuklappen"` → its files gone and the tree begins with
    `button "Alle 2 neuen Unterlagen"` (a new file out of sight); `--tap "Übungsblätter, Ordner, aufklappen"` → "Übungsblatt
    1" … "4", then the folder "Lösungen" (after the sheets, `apps/mobile/src/screens/documents/folderLayout.ts#solutionsLast`).
    `--tap "Alle 6 Sitzungen"` → the page "Sitzungen", "S100 Mathe · 6 Sitzungen" (`link`, opens the module), tiles "2" "Mo
    19.10." "Lineare Gleichungssysteme" "1 Unterlage" … "6" "Mo 16.11. · heute" "Optimierung univariater Funktionen" "1 neu ·
    1 Unterlage", "7" "Mo 23.11." "Multivariate Funktionen" "leer" (no time on a tile; iPad PNG: six in one row, "6" framed).
    Unit (which nodes, the order, what opens by itself, the budget, the badge): `npx vitest run
    apps/mobile/src/screens/documents/treeModel.test.ts apps/mobile/src/screens/documents/treeChildren.test.ts`.
  - When the tint goes is when "neu" goes: a file opened or marked as read, an ILIAS object opened (one without a link:
    tapped), an edit expanded (marked when leaving the page, `apps/mobile/src/screens/documents/useSeenOnLeave.ts#useSeenOnLeave`).
    `WEB --viewport iphone --route /studium/S100 --tap Probe-Zwischentest` → `# opened: …`, its row "Link" without "neu ·".
    Folders that opened by themselves stay open while the page is shown, and on the next visit only what still holds
    something new opens (`apps/mobile/src/screens/documents/useTreeOpen.ts#useTreeOpen`; the web harness's next run is a new
    install: device); what a refresh brings meanwhile opens on the next visit, never on top
    (`apps/mobile/src/screens/documents/treeModel.ts#keptOpen`). A folder standing open, by itself or by hand, sees its own
    "neu" or edited description when the page is left (`apps/mobile/src/screens/documents/treeModel.ts#seenChanges`). A new
    folder with nothing new in it counts as one new thing in every folder above it, and a page text the teacher emptied keeps
    its row, struck through, until seen (no such case in the demo). Unit: `npx vitest run
    apps/mobile/src/screens/documents/treeModel.test.ts apps/mobile/src/screens/documents/treeChildren.test.ts
    packages/uni/src/documents/textChanges.test.ts`.
  - The tree's state is the page's (`apps/mobile/src/screens/documents/useTreeOpen.ts#useTreeMemory`): `WEB --viewport iphone
    --route /studium/S100 --tap "Übungsblätter, Ordner, aufklappen" --tap Überblick --tap Unterlagen` → `button "Übungsblätter,
    Ordner, zuklappen"` and "Übungsblatt 1" … "4" still there; `--type ubung --tap Überblick --tap Unterlagen` → `textbox "In
    S100 suchen": ubung`, the found rows. Selecting: `--tap-exact Mehr --tap "Unterlagen auswählen" --tap-exact Auswählen --tap
    "Vorlesungsfolien, Ordner, zuklappen"` → "1 ausgewählt", `button "Teilen"` (the file chosen in the folder closed since,
    `apps/mobile/src/screens/documents/treeModel.ts#chosenFiles`).
  - `… --date 2026-11-21` → "Sitzungen" "6 Sitzungen" without "neu", closed; `--tap "Sitzungen, 6"` → "Sitzung 6 · Optimierung
    univariater Funktionen" "Mo 16.11. · 10:15–11:45 · 1 Unterlage", "Alle 6 Sitzungen" (no row for the empty Sitzung 7).
  - A whole semester (`unterlagen-sessions-window`, `apps/mobile/src/screens/documents/treeModel.ts#sessionNodes`,
    `apps/mobile/src/screens/documents/sessionCells.ts#sessionShelf`): `node scripts/web-shot.mjs --demo large --date
    2026-11-30 --time 09:00 --viewport iphone --route /studium/S100` → "Sitzungen" "1 neu · 14 Sitzungen" open by itself to
    "Sitzung 8 · Komparative Statik" with "Folien Sitzung 8" "neu · Mo 30.11." (also the lead card's way in, on Überblick), then
    `button "Alle 14 Sitzungen"`; `--tap "Alle 14 Sitzungen"` (or `--route "/unterlagen/sitzungen?ordner=module:S100"`) →
    "Sitzungen", "S100 Mathe · 14 Sitzungen", "1" "Mo 12.10." … "8" "Mo 30.11. · heute" … "14" "Mo 11.01."; `… --tap "Sitzung
    8, Komparative"` → heading "Komparative Statik". Unit: `npx vitest run apps/mobile/src/screens/documents/sessionCells.test.ts`.
  - Many new files (`unterlagen-many-new`, `apps/mobile/src/screens/documents/treeModel.ts#autoOpen`,
    `apps/mobile/src/screens/documents/newFiles.ts#readingFirst`): `node scripts/web-shot.mjs --demo large --date 2026-11-30
    --time 09:00 --viewport iphone --route /studium/S110` → `tab "Unterlagen, 28 neu"`, the tree begins with `button "Alle 28
    neuen Unterlagen"`, then "Kursseite"; the course's own new files tinted in place; "Übungsblätter" "6 neu · 17 Unterlagen"
    open by itself with "Übungsblatt 07" "2 neu · 2 Unterlagen" and "Übungsblatt 06" open (latest first), the older sheets
    closed with "1 neu"; "Lehrvideos (sind auch in den Folien verlinkt)" "11 neu · 29 Unterlagen" closed but tinted (the rows
    that open by themselves stop at about 12: decision 2, 06.12.). iPhone PNG: the first screen is the sheets, not a wall of
    recordings. `--tap "Alle 28 neuen Unterlagen"` → the course's page of new files, "28 neu" (`unterlagen-new-course`).
  - `WEB --viewport iphone --route /studium/S100 --tap "Kursseite, Text geändert"` → the whole page in place, "Willkommen!
    Folien, Übungsblätter und Altklausuren finden Sie hier. Fragen bitte ins Forum. Die Vorlesung ist ab sofort im Hörsaal 21."
    with the change marked at its top (`PageSections`; the row itself then says only "Kursseite"; tints: PNG). A folder's own
    page text is its first row, "Seitentext": `WEB --viewport iphone --route /studium/E230` → "Organisatorisches" "2 neu · 2
    Unterlagen" open by itself, "Seitentext", "Course Outline" "neu", "Reading List" "neu"; `--tap Seitentext` → "Room changes
    are announced here and in Alma.".
  - `WEB --route /studium/info/S100 --tap "Kursseite, aufklappen"` (the Kursseite is Modulinfo's) → iPhone "Woche 1 · Mo 12.10. ·
    Vektoren und Matrizen ·
    Aufzeichnung" … "Woche 14 · Mo 11.01. · Wiederholung und Klausurvorbereitung"; iPad columns "Woche" "Datum" "Vorlesung"
    "Übung" "Video".
- `unterlagen-tree-search` (web) "In S100 suchen" above the tree narrows it to the titles holding every word typed, folded as
  the document search folds them, under their folders, open; also sessions "Sitzungen" doesn't show and what "Weiteres"
  holds; no PDF text (that is Studium's search). `apps/mobile/src/screens/documents/treeSearch.ts#searchTree`
  - `WEB --viewport iphone --route /studium/S100 --type "ubung 1"` → "Übungsblätter", "Übungsblatt 1", "Lösungen", "Lösung
    Übungsblatt 1", no "Kursseite", no "Formelsammlung". `--type "Folien Sitzung 2"` → "Sitzungen", "Sitzung 2 · …", "Folien
    Sitzung 2" (no "Alle 6 Sitzungen"); "Sitzungen" and the session above the file are text, no `button` (open for the search,
    they don't close). `--type Makro` → "Keine Unterlage gefunden.". iPad PNG (`--type ubung`): the found
    rows in the right column, the exercise "Abgabe Übungsblatt 4" among them. Unit: `npx vitest run
    apps/mobile/src/screens/documents/treeSearch.test.ts`.
- `unterlagen-coursepage-links` (web; Safari itself: device) links in a teacher's page, tappable where they stand.
  `apps/mobile/src/screens/documents/PageLinkText.tsx#RunsText`, `apps/mobile/src/screens/documents/pageLink.ts#linkDestination`,
  `packages/uni/src/ilias/pageLinks.ts#linkTarget`
  - `WEB --viewport iphone --route /studium/info/S100 --tap "Kursseite, aufklappen"` → `.after.aria.txt` `link "Aufzeichnung"`, `link
    "Blatt 1"` …; the rows of weeks whose Monday is today or later have no "Aufzeichnung" (the demo's recording comes the day after).
  - `… --tap-exact Aufzeichnung` → `# opened: https://timms.example.org/tp/s100-1`.
  - `… --role link --tap "Blatt 3"` → the folder screen "Übungsblätter" (an ILIAS folder the app shows opens in the app).
  - "Diese Woche", the last row of the module page's dates: `WEB --viewport iphone --date 2026-11-24 --route /studium/S100 --tap
    Überblick` →
    `.aria.txt` `link "Blatt 6"`
    and `link "Aufzeichnung"` in "Übung: Blatt 6 · Video: Aufzeichnung" (`apps/mobile/src/screens/documents/ThisWeek.tsx#ThisWeek`);
    `… --tap-exact Aufzeichnung` → `# opened: https://timms.example.org/tp/s100-7`.
  - A sheet a week plan only names opens it (`apps/mobile/src/screens/documents/weekNames.ts#namedDetails`, `apps/mobile/src/screens/documents/weekNames.ts#placesByName`): `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00
    --viewport iphone --route /studium/S110 --tap Überblick` → "Sternchenaufgaben: Aufgabe 2 · Bearbeitungszeitraum: Übungsblatt 8 · Tutorium:"
    `link "Übungsblatt 7"` (sheet 8 isn't in ILIAS yet: text); `… --role link --tap "Übungsblatt 7"` → `# opened document: S110
    Übungsblatt 07.pdf`. Unit: `npx vitest run apps/mobile/src/screens/documents/weekNames.test.ts`.
  - A mailto link opens `/mail-neu?an=…` (`linkDestination`, unit): nobody on the web, the demo's pages have none.
  - `WEB --viewport iphone --route /studium/info/S100 --tap "Kursseite, aufklappen" --scroll 300` (`--dark` too) → PNG: links
    underlined in `accentText`, "Blatt 11" on one line. `--viewport ipad` (no scroll) → PNG: the columns "Übung" and "Video" of
    links.
  - Unit: `npx vitest run packages/uni/src/ilias apps/mobile/src/screens/documents/pageLink.test.ts
    apps/mobile/src/screens/documents/courseWeek.test.ts apps/mobile/src/screens/documents/pageLayout.test.ts
    packages/uni/src/documents/completeness.test.ts`.
- `unterlagen-inline-folders` (web) a folder's screen shows a small folder of files as its files under its name; the module
  page's tree has none (every folder is a node). `apps/mobile/src/screens/documents/folderLayout.ts#inlineFolder`
  - `WEB --viewport iphone --route /unterlagen/5310121` → "Übungsblatt 1" … "4", then "LÖSUNGEN" over "Lösung Übungsblatt 1" ….
    `WEB --viewport iphone --route /studium/B180` → "Vorlesungsfolien" "1 neue Fassung · 3 Unterlagen" open by itself (no
    "VORLESUNGSFOLIEN"), its third file "Folien Kapitel III – Der Jahresabschluss" "neue Fassung · So 15.11." "Fassung 2", then
    "Übungen" "2 Unterlagen" closed, "Hausaufgabe 2: Buchungssätze" "Übung · Abgabetermin: Sa 21.11., 23:55",
    "Vorlesungsaufzeichnungen" "Link" "Nur im Uni-Netz abrufbar."; `tab "Unterlagen, 1 neu"`.
- `unterlagen-latest-first` (web) a run of small folders numbered week by week ("Übungsblatt 01" … "07"), latest first,
  without labels that repeat their first row; other folders keep ILIAS's order whatever their files' dates (B180's
  "VORLESUNGSFOLIEN" before "ÜBUNGEN", also with `--network outside`). `apps/mobile/src/screens/documents/folderLayout.ts#latestFirst`, `apps/mobile/src/screens/documents/folderLayout.ts#repeatsFirstRow`
  - `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00 --viewport iphone --route /unterlagen/5320040` → heading "Übungsblätter", first "Übungsblatt 07" "neu · So 29.11.",
    "Daten zu Übungsblatt 07", then "Übungsblatt 06" … last "Übungsblatt 01", "Lösung Übungsblatt 01"; no caps label over a
    group (each group's first file carries its folder's name). iPad PNG: the groups two to a line, 07 and 06 first, the
    seventh (01) alone on its line at the others' width. Unit: `npx
    vitest run apps/mobile/src/screens/documents/folderLayout.test.ts`.
- `unterlagen-module-empty` (web) `WEB --viewport iphone --route /studium/E130` → `tab "Unterlagen" [selected]` (no badge), "Noch
  keine Unterlagen." "Hinzufügen"; `--tap Überblick` → "Modulinfo" (`/studium/B110` the same).
- `unterlagen-search` (web for titles and the hit opened; PDF text and snippets: Mac) `apps/mobile/src/screens/documents/SearchResults.tsx#SearchResults`
  - `WEB --viewport iphone --route /studium/suche --type Folien` → "UNTERLAGEN · 17 TREFFER", first "Tutorium Gruppe 2 – Folien
    Woche 4" "S100 Mathe · Do 12.11.", "Folien Session 6" "neu · B290 Global Strategy · Mo 16.11.";
    `--type "Folien Session 6"` → "UNTERLAGEN · 1 TREFFER"; plus `--tap "Folien Session 6"` → `# opened document: B290 Folien
    Session 6.pdf`.
  - `--type Elastizitat` → "Nichts gefunden."; `--type xy` → "Mindestens 3 Buchstaben."; `--type Makro` → "2 MODULE",
    "Keine Unterlage gefunden."; `--type E1` → "3 MODULE", "Unterlagen ab 3 Buchstaben.".
- `unterlagen-own-files` (web, also with the real-size demo's 60 files; the Files app's picker and the file in the Files app:
  Mac) "Datei hinzufügen" (the module page's ⋯, or the page "Eigene Dateien") puts the picked file into the module's folder,
  where "Eigene Dateien" lists it and it opens (web: the browser's file into the in-memory folder,
  `apps/mobile/src/native/webFiles.ts#createWebFiles`) `apps/mobile/src/screens/documents/OwnFiles.tsx#OwnFilesRow`,
  `apps/mobile/src/screens/documents/OwnFilesScreen.tsx#OwnFilesScreen`
  - `node scripts/web-shot.mjs --date 2026-11-16 --time 14:00 --viewport iphone --route /studium/B180 --expect-aria-not
    "Probeklausur-B180" --tap-exact Mehr --expect-aria 'button "Datei hinzufügen"' --files
    scripts/journeys-files/Probeklausur-B180.txt --tap "Datei hinzufügen" --expect "Eigene Dateien" --tap "Eigene Dateien"
    --expect-aria 'button "Probeklausur-B180 TXT"' --tap "Probeklausur-B180" --expect "# opened document: Probeklausur-B180.txt"
    --name <run>` → exit 0; without `--files` exit 1 (nothing added, no "Eigene Dateien" row).
  - `node scripts/web-shot.mjs --demo large --date 2026-11-30 --time 09:00 --viewport iphone --route /studium/S110 --tap "Eigene Dateien"` (or `--route
    /unterlagen/eigene/S110`) → heading "Eigene Dateien", `button "Datei hinzufügen"`, `link "S110 Datenanalyse, Modulseite
    öffnen"`, first the module folder's own files "Formelsammlung eigene Notizen", "Lernzettel Klausur", "Stundenplan
    Tutorien" "PNG", "Zusammenfassung Kapitel 1 bis 3", then "ALTKLAUSUREN" (8), "CODES/SKRIPTE/DATEN/AUFZEICHNUNGEN AUS DEM
    DATA SCIENCE LAB › R LAB 1" … (the folder's ILIAS title, as the module page names it; never its name on disk,
    "CODES-SKRIPTE-…"); no path in a row's meta, a PDF without its type. iPad PNG: the groups in two columns.
    `/unterlagen/eigene/E130` → "Noch keine eigenen Dateien." `button "Datei hinzufügen"`. `/unterlagen/eigene/XX999` (a code
    the catalog doesn't have) → "Dieses Modul steht nicht im Katalog.", no "Datei hinzufügen" (`--expect-aria-not 'button
    "Datei hinzufügen"'`).
  - Unit: `npx vitest run apps/mobile/src/screens/documents/useOwnFileActions.test.ts
    apps/mobile/src/screens/documents/ownFilesText.test.ts apps/mobile/src/native/webFiles.test.ts
    packages/uni/src/documents/ownFiles.test.ts`.
- `unterlagen-download-toast` (nobody; words unit-tested: `npx vitest run apps/mobile/src/screens/documents/downloadNotice.test.ts`;
  outside the university network "ILIAS antwortet nicht: Außerhalb der Uni geht es nur mit eduVPN." with its "eduVPN im App
  Store" action: `npx vitest run apps/mobile/src/state/appStore.vpn.test.ts`)
  `apps/mobile/src/screens/documents/downloadNotice.ts#downloadNotice`
- `unterlagen-vpn` (web) on the module page, above the tree, in its short form
  `apps/mobile/src/screens/documents/ModuleIlias.tsx#ModuleFiles`, `apps/mobile/src/screens/shared/VpnNotice.tsx#VpnNotice`
  - `WEB --network outside --route /studium/B180 --viewport iphone` → after the switch "ILIAS und Alma nur mit eduVPN
    erreichbar.", `button "Aktualisieren"`, `button "Was tun?"`, then "Kursseite"; iPad: the same under "Unterlagen", one line
    with the buttons at its end (PNG). `--tap "Was tun?"` → `alertdialog "eduVPN"` "ILIAS und Alma sind von außerhalb der Uni nur mit
    eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antworten ILIAS und Alma
    gerade nicht, versuch es später noch einmal.", `button "eduVPN im App Store"`, `button "OK"`. `--network offline` → "Keine
    Verbindung zum Internet." "Aktualisieren", no eduVPN. With the network there (no `--network`): no line above the tree.
- Nobody (the demo has none): `unterlagen-no-course`, `unterlagen-edits-more`, `unterlagen-refresh-state` (`--tap Aktualisieren`
  only proves exit 0), `unterlagen-pending`, `unterlagen-lock`.
- Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.
  - `RUN --routes "neu=/unterlagen/neu,ordner=/unterlagen/5310111,s100=/studium/S100::scroll" --name unterlagen-rows` → titles
    never cut, "neu"/"neue Fassung" first in the meta, two lines iPhone, one iPad; B180 "neue Fassung · S. 2–3"
    (`unterlagen-version-pages`).
  - `RUN --routes "oeffnen=/unterlagen/neu::tap=Reading List" --name unterlagen-open` → the system preview, then seen.
  - `RUN --routes "teilen=/unterlagen/neu::tap=Neue Unterlagen von S100 Mathe teilen" --name unterlagen-teilen` → one share
    sheet, both files (`unterlagen-new-share-all`; absent on web).
  - `RUN --routes "auswahl=/unterlagen/5310111::tap=Auswählen|Kapitel 3|Teilen" --name unterlagen-auswahl` → share sheet.
  - `RUN --routes "hinzu=/studium/S100::tap=Mehr|Datei hinzufügen" --name unterlagen-hinzu` → the document picker.
  - `RUN --routes "suche=/studium/suche::type=Elastizität" --name unterlagen-suche` → rows with "S. n" and excerpts.
  - `RUN --devices "iPad Air 11-inch (M4)" --landscape --routes "b180=/studium/B180" --name unterlagen-ipad` → as the web iPad.
- Android (emulator, by hand): the release build with the debug start URL (`EXPO_PUBLIC_SA_DEBUG=1 npx expo prebuild --platform
  android --clean`, then `./gradlew assembleRelease`), signed in to the demo with a picked folder. `START <route>` = `adb shell am
  force-stop io.github.pdotwalt.studiumautopilot`, then `adb shell am start -a android.intent.action.VIEW -d
  "'studiumautopilot://sa-debug?route=<route>'" io.github.pdotwalt.studiumautopilot`. Opening and sharing:
  `apps/mobile/src/ui/openDocument.android.ts#openDocument`, `apps/mobile/src/native/documentFiles.android.ts#openInApp`,
  `apps/mobile/modules/document-files/android/src/main/java/io/github/pdotwalt/studiumautopilot/documentfiles/Handing.kt`.
  - `unterlagen-file-open`: `START /unterlagen/neu`, tap a file → the PDF in a viewer (Drive's on the emulator); `adb shell
    dumpsys activity activities` has `act=android.intent.action.VIEW dat=content://com.android.externalstorage.documents/tree/…/document/…`
    (the file's own URI in the picked folder) `typ=application/pdf flg=0x10080003` (read and write grant), and `adb shell dumpsys
    activity permissions` the viewer's grant with `mode=0x3 owned=0x3 global=0x0` (the intent's, not a lasting one). The same from
    a module page (`START /studium/E230`, a slide), a folder (its Organisatorisches, "Reading List") and Studium's search ("Solow").
    Never "Die Datei gibt es auf diesem Gerät nicht mehr." for a file that is there.
  - No app: `adb shell "echo x > '/sdcard/Documents/Studium Autopilot/E230 Macroeconomics II/Notizen.xyzq'"`, `START
    /unterlagen/eigene/E230`, tap "Notizen" → toast "Diese Datei lässt sich hier nicht öffnen.", and no `START u0` in `adb logcat`
    (no app gets a file of no known type).
  - `unterlagen-new-select` (Teilen): `START /unterlagen/neu`, Auswählen, three files, Teilen → the system's "Sharing 3 files";
    after a target is picked, `dumpsys activity activities` has `act=android.intent.action.SEND_MULTIPLE … flg=0x…1 … clip={application/pdf
    3 items …}` and `dumpsys activity permissions` three grants to it with `mode=0x1`. With the module's test APK installed
    (`:document-files:assembleDebugAndroidTest`, `adb install -t`), the target "SA Testempfänger" is another app that reads them:
    `adb logcat -s ShareReceiver` → "3 files received" and each file's size. One file (its long press › Teilen) the same with `SEND`.
  - `unterlagen-own-files` (adding): `adb push <a PDF> /sdcard/Download/`, `START /studium/B180`, Mehr › Datei hinzufügen › the
    picker's Downloads › the file → the file in `/sdcard/Documents/Studium Autopilot/B180 Jahresabschluss/` with the same bytes
    (`adb shell cmp`), "Eigene Dateien" lists it and opens it, and no copy left in the app's cache (`adb shell run-as
    io.github.pdotwalt.studiumautopilot find cache -name '<name>'`; `run-as` needs a debuggable build).
  - `unterlagen-version-pages` and PDF text (`apps/mobile/modules/document-files/android/src/main/java/io/github/pdotwalt/studiumautopilot/documentfiles/PageTexts.kt`),
    on an API 35+ image (Android's PDF text) and an API 30 one (the bundled PDFium, through the release build's minifier): after
    the demo's first sync `START /unterlagen/neu` → B180's "Folien Kapitel III – Der Jahresabschluss" with "neue Fassung · S. 2–3";
    `START /studium/suche`, type "Imparit" → "UNTERLAGEN · 1 TREFFER", the slides at "S. 3" with "Vorsichtsprinzip und
    Imparitätsprinzip". 0 `FATAL EXCEPTION` in `adb logcat`.
  - Instrumented: `./gradlew :document-files:connectedAndroidTest` in the prebuilt Android project, the one the build above
    makes (`HandingTest`, `AttachmentProviderTest`, `PageTextsTest` with the rest; `PageTextsTest` on an API 35+ and an API 30
    image, its PDFs from `node apps/mobile/modules/document-files/android/pdf-fixtures.mjs`).
  - Backup and restore (docs/app-data.md › Android's backup), the same build made `debuggable true` in the generated
    `android/` only, for `run-as`; `apps/mobile/plugins/android/withBackupRules.js#backupRules`,
    `apps/mobile/src/services/documents.ts#adoptContainer`. As root: `bmgr enable true`, `bmgr transport
    com.android.localtransport/.LocalTransport`, `settings put secure backup_local_transport_parameters is_encrypted=true`
    (without it the app's data isn't taken: `disableIfNoEncryptionCapabilities`; `is_device_transfer=true` for a transfer), the
    app launched once (a force-stopped app is never backed up), then `bmgr backupnow io.github.pdotwalt.studiumautopilot`. The
    transport's file `/data/data/com.android.localtransport/files/1/_full/<package>` is a tar: only `_manifest`,
    `f/SQLite/studium-autopilot.db` and its `-wal`. A new phone: save `files/` of `com.android.localtransport`, wipe the AVD, put it
    back (`chown -R system:system`, `restorecon -R`; after an `am force-stop` of the transport, `pm disable` and `pm enable` it),
    install, `bmgr restore 1 <package>`. A reinstall: `adb uninstall`, `bmgr autorestore true`, `adb install`. Then: `no_backup`
    and `shared_prefs` empty, a new `deviceId` at the first launch (`run-as … cat files/SQLite/studium-autopilot.db`, read on the
    PC), the folder asked for again; after the pick and the sign-in no file counted as deleted and `no_backup/device-marker` there.
    Restore the settings afterwards (Google's transport, `settings delete secure backup_local_transport_parameters` and
    `backup_auto_restore`, `bmgr enable false`).

- `unterlagen-fit` (web; Mac for SF Pro) every text of Neue Unterlagen fits at every width and text size (the worst case has no
  long ILIAS names: `docs/demo.md` › Worst case). `scripts/fit-probe.mjs#probeLayout`, `scripts/fit-sweep.mjs#sweepViewport`
  - `node scripts/web-shot.mjs --fit --route /unterlagen/neu --viewport iphone,ipad-narrow,ipad-portrait,ipad --name <run>`, then
    with `--demo worst` → exit 0, `fit.txt` without a `new` line (the known ones in `scripts/fit-baseline.json`; a `gone` line, a
    known one that no longer fails, and a finding only web has: `scripts/README.md` › Text fit).

## Gotchas

- `--tap "Sitzung 6"` meets the file "Folien Sitzung 6" first: use "Sitzung 6 ·" for the session row.
- Group and file order on Neue Unterlagen follows the download time, one instant in the demo (S100 lists 15.11. before 16.11.).
- Web has no PDF page text ("S. n–m", hits inside PDFs, excerpts) and no "Alle teilen". Dates are days back from `--date`.
- `--network outside`: the eduVPN notice's Aktualisieren on a module page refreshes the documents alone, but in the demo that
  also reads Alma's timetable again (`apps/mobile/src/services/refresh.ts#demoTimetableAgain`: the demo's comparison stays due
  while outside), so web can't show which services such a refresh names; `npx vitest run apps/mobile/src/state/appStore.vpn.test.ts`.
