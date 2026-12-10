# Postfach

The university mailbox: the list (`/postfach`), a mail's page (`/postfach/<uid>?ordner=…`) and the new-mail sheet (`/mail-neu`).
The demo mailbox is invented and in memory: nothing reaches a server. Behaviour:
[`docs/screens.md` › Postfach](../../../../docs/screens.md#postfach), protocol [`docs/mail.md`](../../../../docs/mail.md).

## How to get to it (user POV)

- ≡ › Postfach. Inside: the tabs, a row opens the mail, the pencil opens `/mail-neu`. On a mail: back; Antworten, Allen antworten
  (more than one recipient), Weiterleiten; an attachment row. A mailto link opens `/mail-neu?an=…`.

## Sub-features

`WEB` = `node scripts/web-shot.mjs --date 2026-11-16 --time 10:00 --name <run>`. Demo inbox: 108 Fachschaft (unread), 107
ILIAS (unread), 106 Prüfungsamt (unread, markiert, PDF), 105 Lena Muster, 104 Universitätsbibliothek, 103 Zentrum für
Datenverarbeitung, 102 Career Service, 101 Dr. Jonas Beispiel (PDF); sent 12, 11; draft 3; one recipient each, no Kopie. Field
values are in `.aria.txt`: `textbox "<label>": <value>`, or for a field with a placeholder (Von) `textbox "<label>":` with the
child lines `/placeholder: <placeholder>` and `text: <value>`. Tap a row by part of the sender.

- `postfach-tabs`, `postfach-rows` (web; Mac for fit) `apps/mobile/src/screens/mail/MailboxScreen.tsx#MailboxScreen`,
  `apps/mobile/src/screens/mail/mailText.ts#listTime`
  - `WEB --route /postfach` → `button "Neue Mail"`, `tab "Eingang 3" [selected]`, `tab "Gesendet"`, `tab "Entwürfe"`; eight
    rows: "Ungelesen, Fachschaft Wirtschaftswissenschaft, Einladung: Spieleabend der Fachschaft am Donnerstag, 08:12",
    "Ungelesen, ILIAS Universität, …, 07:31", "Ungelesen, Prüfungsamt Wirtschaftswissenschaft, Prüfungsanmeldung: …, gestern,
    markiert, Anhang", "Lena Muster, …, 14.11.", "Universitätsbibliothek, …, 12.11.", "Zentrum für Datenverarbeitung, …,
    10.11.", "Career Service, …, 07.11.", "Dr. Jonas Beispiel, Folien zur Vorlesung B110, Woche 3, 04.11., Anhang". iPad: "markiert
    · Anhang" on the name's line.
- `postfach-sent-drafts` (web) `apps/mobile/src/screens/mail/mailText.ts#rowPerson`
  - `WEB --route /postfach --tap Gesendet` → `tab "Gesendet" [selected]`, "An Lena Muster" "14.11." "Re: Tutorium B180 fällt am
    Freitag aus", "An Prüfungsamt …" "01.11." "Frage zur Anrechnung …". `--tap Entwürfe` → only "An Dr. Jonas Beispiel"
    "gestern" "Frage zu Aufgabe 2".
  - `WEB --viewport iphone --route /postfach --tap "Neue Mail" --tap "Kopie und Blindkopie" --field Kopie --type c@example.org
    --field Betreff --type "Nur Kopie" --tap Senden --tap Gesendet` → first row "Ohne Empfänger" "10:00" "Nur Kopie"; `--tap
    "Nur Kopie"` → "Kopie c@example.org", no An line, no "Allen antworten".
- `postfach-open`, `postfach-attachment-row`, `postfach-read` (web) `apps/mobile/src/screens/mail/MailScreen.tsx#MailScreen`,
  `apps/mobile/src/screens/mail/mailSession.ts#markSeen`
  - `WEB --route /postfach --tap Prüfungsamt` → `button "Zurück"`, `heading "Prüfungsanmeldung: Fristen und Hinweise für dieses
    Semester" [level=1]`, `button "Antworten"`, `button "Weiterleiten"` (no "Allen antworten"), text "Prüfungsamt
    Wirtschaftswissenschaft Sonntag, 15. November 2026, 14:05 pruefungsamt@wiwi.example.org An Alex Beispiel
    <alex.beispiel@student.example.org> Liebe Studierende, …", `button "Merkblatt Prüfungsanmeldung.pdf PDF · 1 KB"`; `.txt` "1."
    … "3.", "ANHÄNGE". `--route "/postfach/106?ordner=inbox"` gives the same `.aria.txt`.
  - `WEB --route /postfach --tap Prüfungsamt --tap Zurück` → `tab "Eingang 2"`, the row without "Ungelesen".
- `postfach-body`, `postfach-links` (web; Safari: device; a mailto link: web, `--mail edge`) `apps/mobile/src/screens/mail/MailBody.tsx#MailBody`
  - `WEB --viewport iphone --route "/postfach/102?ordner=inbox"` → `link "Zur Anmeldung"`, "Praktikumsbörse … Workshops •
    Lebenslauf und Anschreiben • Vorstellungsgespräche üben"; `/postfach/107?ordner=inbox` → `link
    "https://ilias.example.org/goto/crs_100"`, "Diese Mail wurde automatisch von ILIAS erzeugt."; `/postfach/12?ordner=sent` →
    "das Tutorium am Freitag fällt leider aus." last.
  - `… /102 … --tap "Zur Anmeldung"` → `# opened: https://career.example.org/boerse`; `/107 … --role link --tap crs_100` →
    `# opened: https://ilias.example.org/goto/crs_100`.
  - `WEB --mail edge --viewport iphone --route /postfach --expect "Unbekannter Absender" --tap "Unbekannter Absender" --expect
    "Rückfragen zur Hausarbeit" --role link --tap sekretariat --expect-aria 'textbox "An": sekretariat@wiwi.example.org'` → exit 0:
    the mailto link opens "Neue Mail" with An filled (`MailBody.tsx#openLink`); without `--mail edge` exit 1 (no such row).
- `postfach-ipad-column` (web, PNG) `apps/mobile/src/screens/mail/mailLayout.ts#mailTextColumn`
  - `WEB --viewport ipad --route /postfach --tap Prüfungsamt` → `ipad_postfach.after.png`: text in a column of about half the
    width, ANHÄNGE in the right column.
- `postfach-draft-no-actions`, `postfach-not-found` (web)
  - `WEB --viewport iphone --route "/postfach/3?ordner=drafts"` → heading "Frage zu Aufgabe 2", no Antworten, no Weiterleiten.
  - `WEB --viewport iphone --route "/postfach/999?ordner=inbox"` → heading "Mail", "Diese Mail ist nicht mehr im Postfach.".
- `postfach-attachment-open` (web for the file; Mac, not run, for the preview) `apps/mobile/src/ui/openDocument.ts#openDocument`
  - `WEB --route "/postfach/106?ordner=inbox" --role button --tap Merkblatt` → `.after.txt` line 2 `# opened document: Merkblatt
    Prüfungsanmeldung.pdf`, both viewports. Not verified (no harness causes them): "lädt …", a failed fetch, "Diese Datei lässt
    sich hier nicht öffnen.", "Der Anhang ist nicht mehr auf diesem Gerät. …"; `openDocument`'s answers are unit-tested in
    `apps/mobile/src/ui/openDocument.test.ts`, the last sentence on iOS ("Tippe ihn noch einmal an") and in the Windows app
    ("Öffne ihn noch einmal") in `apps/mobile/src/screens/mail/mailText.test.ts` (`apps/mobile/src/screens/mail/mailText.ts#attachmentGoneText`).
- `postfach-compose`, `postfach-compose-copies`, `postfach-compose-mailto`, `postfach-compose-fill` (web)
  `apps/mobile/src/screens/mail/ComposeSheet.tsx#ComposeSheet`
  - `WEB --route /mail-neu` → `button "Abbrechen"`, "Neue Mail", `button "Senden"`, `textbox "Von":` with `/placeholder:
    vorname.nachname@student.uni-tuebingen.de` and `text: Alex Beispiel <alex.beispiel@student.example.org>`, An empty, `button "Kopie und
    Blindkopie"`, "Betreff", "Text", "Anhänge", `button "Anhang hinzufügen"`. `--tap "Kopie und Blindkopie"` → "Kopie",
    "Blindkopie", no such button.
  - `WEB --viewport iphone --route "/mail-neu?an=test@example.org"` → the An textbox `test@example.org`.
  - `WEB --viewport iphone --route /mail-neu --field An --type anna@example.org --field Betreff --type "Betreff Test" --field
    Text --type "Hallo Anna"` → `textbox "An": anna@example.org`, `textbox "Betreff": Betreff Test`, `textbox "Text": Hallo
    Anna`, Von unchanged.
- `postfach-compose-checks` (web; the size check: `postfach-attachment-add`) the sheet stays open:
  - `WEB --route /mail-neu --tap Senden` → "Trag bei An mindestens eine Adresse ein."; `--field Von --type kaputt --tap Senden` →
    "Trag bei Von deine Uni-Adresse ein."; `--viewport iphone --route "/mail-neu?an=a@example.org, kaputt" --tap Senden` → "Das
    ist keine Mail-Adresse: kaputt.".
- `postfach-send` (web, demo only; "Sendet …" and "Die Kopie unter Gesendet fehlt.": web, `--mail slow|no-copy`) `packages/demo/src/mail/mailbox.ts#createDemoMailbox`
  - `WEB --viewport iphone --route /postfach --tap "Neue Mail" --field An --type anna@example.org --field Betreff --type
    "Betreff Test" --field Text --type "Hallo Anna" --tap Senden --tap Gesendet` → first row "An anna@example.org" "10:00"
    "Betreff Test". `--tap "Neue Mail" --tap Abbrechen` → back on "Postfach" "Eingang 3".
  - `WEB --mail slow --viewport iphone --route /mail-neu --field An --type anna@example.org --tap Senden --expect-aria 'button
    "Sendet …" [disabled]' --shot sending` → exit 0, `iphone_mail_neu.sending.txt` "Sendet …" (the send takes 3 s); without
    `--mail slow` exit 1 (the sheet is closed by then).
  - `WEB --mail no-copy --viewport iphone --route /postfach --tap "Neue Mail" --field An --type anna@example.org --field Betreff
    --type "Betreff Test" --tap Senden --expect "Gesendet. Die Kopie unter Gesendet fehlt." --tap Gesendet --expect "Re: Tutorium
    B180" --expect-not "Betreff Test"` → exit 0 (the toast, and no row of the mail under Gesendet); without `--mail no-copy` exit
    1.
  - `WEB --viewport iphone --route /postfach --tap Prüfungsamt --tap Antworten --tap Senden` → the mail page with toast
    "Gesendet."; `--tap Zurück --tap Gesendet` → first row "An Prüfungsamt …" "10:00" "Re: Prüfungsanmeldung: …".
- `postfach-reply` (web)
  - `WEB --route /postfach --tap Prüfungsamt --tap Antworten` → `textbox "An": Prüfungsamt Wirtschaftswissenschaft
    <pruefungsamt@wiwi.example.org>`, `textbox "Betreff": "Re: Prüfungsanmeldung: Fristen und Hinweise für dieses Semester"`,
    `textbox "Text": "Am Sonntag, 15. November 2026, 14:05 schrieb Prüfungsamt Wirtschaftswissenschaft: > Liebe Studierende, …"`.
  - `WEB --viewport iphone --route "/postfach/12?ordner=sent" --tap Antworten` → `textbox "An": Lena Muster
    <lena.muster@student.example.org>`, Text "Am Samstag, 14. November 2026, 19:03 schrieb Alex Beispiel: > Hi Lena, …".
- `postfach-forward` (web)
  - `WEB --route /postfach --tap Prüfungsamt --tap Weiterleiten` → "Weiterleiten", An empty, Betreff "Fwd: Prüfungsanmeldung:
    …", Text "-------- Weitergeleitete Nachricht -------- Betreff: … Datum: … Von: … An: …", `button "Merkblatt
    Prüfungsanmeldung.pdf entfernen": Entfernen`; `--tap Entfernen` → both gone.
  - `WEB --viewport iphone --route /postfach --tap Prüfungsamt --tap Weiterleiten --field An --type x@example.org --tap Senden
    --tap Zurück --tap Gesendet` → first row "An x@example.org" "10:00" "Fwd: Prüfungsanmeldung: …", toast "Gesendet.".
- `postfach-reply-all`, `postfach-sent-several` (web, demo only). `S` = `WEB --viewport iphone --route "/mail-neu?an=a@example.org,
  b@example.org" --tap Senden --tap "Seiten und Einstellungen" --tap Postfach --tap Gesendet`.
  - `S` → "An a@example.org und 1 weitere" "10:00" "(Ohne Betreff)"; `S --tap "An a@example.org"` → heading "(Ohne Betreff)",
    Antworten, `button "Allen antworten"`, Weiterleiten, "… An a@example.org, b@example.org Diese Mail hat keinen Text."; `--tap
    "Allen antworten"` → `textbox "An": a@example.org, b@example.org`, `textbox "Betreff": "Re:"`.
  - `S` with `?an=alex.beispiel@student.example.org, b@example.org` and `--tap "An Alex" --tap "Allen antworten"` → `textbox
    "An": b@example.org` alone.
  - `WEB --viewport iphone --route /postfach --tap "Neue Mail" --field An --type a@example.org --tap "Kopie und Blindkopie"
    --field Kopie --type c@example.org --field Betreff --type "Mit Kopie" --field Text --type Hallo --tap Senden --tap Gesendet
    --tap "Mit Kopie"` → `button "Allen antworten"`, "… An a@example.org Kopie c@example.org Hallo"; then `--tap "Allen
    antworten"` → `textbox "An": a@example.org`, `textbox "Kopie": c@example.org`, `textbox "Blindkopie"` open, `textbox
    "Betreff": "Re: Mit Kopie"`.
- `postfach-send-problem` (web, `--mail fails`, the server's refusal; every failure's sentence: unit, `npx vitest run
  apps/mobile/src/screens/mail/mailText.test.ts`) `apps/mobile/src/screens/mail/mailText.ts#failureText`
  - `WEB --mail fails --viewport iphone --route /mail-neu --field An --type anna@example.org --tap Senden --expect "Der
    Mailserver hat die Mail abgelehnt (554). Sie ist nicht verschickt."` → exit 0, the sheet stays open with `button "Senden"`;
    without `--mail fails` exit 1.
- `postfach-empty` (web, `--mail empty`; "Unbekannter Absender": `--mail edge`, `postfach-links`; "Lädt …": not verified, the demo
  lists at once) `apps/mobile/src/screens/mail/MailboxScreen.tsx#MailboxScreen`
  - `WEB --mail empty --viewport iphone --route /postfach --expect "Keine Mails im Eingang." --tap Gesendet --expect "Noch keine
    gesendeten Mails." --tap Entwürfe --expect "Keine Entwürfe."` → exit 0, `tab "Eingang" [selected]` without a count; without
    `--mail empty` exit 1.
- Nobody (the demo never shows them): `postfach-lock` (`apps/mobile/src/services/mail.ts#mailAccess`), `postfach-older` ("Ältere
  laden"; the demo has 8, a page is 50).
- `postfach-attachment-add` (web; the Files app's picker: device) `apps/mobile/src/ui/pickFiles.web.ts#pickFiles` on web
  - `WEB --viewport iphone --route /postfach --tap "Neue Mail" --files scripts/README.md --tap "Anhang hinzufügen" --expect-aria
    'button "README.md entfernen"'` → exit 0, the row "README.md" "MD · … KB" under "Anhänge"; without `--files` exit 1 (the
    chooser opens and nobody fills it).
  - The 25 MB limit: a file of 26 MB outside the repo (`node -e "require('fs').writeFileSync('C:/tmp/gross.bin',
    Buffer.alloc(26*1024*1024))"`), then `WEB --viewport iphone --route /postfach --tap "Neue Mail" --files C:/tmp/gross.bin --tap
    "Anhang hinzufügen" --expect "Zu groß für eine Mail: gross.bin." --expect-aria-not 'button "gross.bin entfernen"'` → exit 0
    (a toast: its check right after the tap).
- Mac (not run): `RUN` = `scripts/mac-sim-run.sh --demo --appearance light --devices "iPhone 18 Pro,iPad Air 11-inch (M4)"`.
  - `postfach-rows`: `RUN --routes "postfach=/postfach::scroll" --name postfach-list` → pencil, three tabs, two-line rows,
    subject never cut, unread dots, "markiert" in warn. The same route `--name postfach-pull` (`postfach-pull`): the list stays
    complete after the pull (web: `WEB --route /postfach --pull --wait 5000` → no "announced" line, `.after.txt` as before).
  - `postfach-open`: `RUN --routes "mail=/postfach::tap=Prüfungsamt" --name postfach-mail` → as the web PNGs; 11" iPad one
    column portrait, two `--landscape`.
  - `postfach-attachment-open`: `RUN --routes "anhang=/postfach::tap=Prüfungsamt|Merkblatt" --name postfach-anhang` → system
    preview "Merkblatt Prüfungsanmeldung.pdf" with a share button.
  - `postfach-compose`: `RUN --routes "neu=/mail-neu::drag" --name postfach-neu` and `"antwort=/postfach::tap=Prüfungsamt|Antworten"`.
  - `postfach-mail-check` (`/debug-mail`, screenshot builds only): `RUN --devices "iPhone 18 Pro" --routes
    "mailcheck=/debug-mail" --name postfach-mailcheck` → IMAP and SMTP lines with status words, STARTTLS true, "closed socket
    refuses: …", "unknown server refused: …", "done"; fail on "WRONG" or "failed: …"; a shot without "done" is not verified.
    `apps/mobile/src/debug/MailCheckScreen.tsx`
- Android (emulator, by hand; the build and `START` of `unterlagen.md` › Android):
  - `postfach-attachment-open`: `START /postfach`, the Prüfungsamt mail, its attachment row "Merkblatt …" → the PDF in a viewer;
    `adb shell dumpsys activity activities` has `act=android.intent.action.VIEW
    dat=content://io.github.pdotwalt.studiumautopilot.documentfiles.attachments/postfach/<id>/Merkblatt%20Pr%C3%BCfungsanmeldung.pdf
    typ=application/pdf flg=0x10080001` (read only, through
    `apps/mobile/modules/document-files/android/src/main/java/io/github/pdotwalt/studiumautopilot/documentfiles/AttachmentProvider.kt`).
    The viewer's own share ("Send file…" in Drive's) reaches the share sheet with the file. `adb shell run-as
    io.github.pdotwalt.studiumautopilot find cache/tmp` (a debuggable build) shows `cache/tmp/postfach/<id>/Merkblatt …` while the
    mail is open, nothing under `postfach` after Back, and nothing after `am force-stop` with a mail open and a new start (give
    the start 20 s).
  - The provider's paths: `AttachmentProviderTest` in `./gradlew :document-files:connectedAndroidTest` (no URI for the database
    or any other file of the app).

## Gotchas

- Times follow the app's clock: today's two mails at 08:12 and 07:31 but never later than ten minutes before now (`--time
  08:00`: "07:50", "07:31"); other rows are whole days back from `--date`. Sent mails get the run's time.
- One demo mailbox per run: sends and reads last only within it; each run starts with three unread.
- A bare `--type` in the sheet fills Von. A direct `/mail-neu` opens over Heute, so Abbrechen and Senden land on Heute; from the
  list it returns to the Postfach. "Merkblatt" also stands in the body text: use `--role button`.
