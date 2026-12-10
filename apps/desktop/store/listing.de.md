# Microsoft Store listing (German)

What Philip pastes into Partner Center, field by field, in the order the submission asks for them. Each field's text is the code
block under its heading; the limit in the heading's comment is Microsoft's, and `node apps/desktop/store/limits.mjs` checks every
block against it. Field names are Partner Center's (English UI).

Every claim is about the Windows app as it is: where the iPhone app does more (notifications, widgets, search in documents, changed
pages, AI assistants, sync), the text leaves it out or says the Windows app doesn't have it yet.

## Properties › Category

Primary **Education**, subcategory **Study aids**; secondary category **Productivity**. Microsoft's table (categories-and-subcategories,
2026-05-27) lists Education with "exam preparation, study-aids" as examples; Productivity has "calendar management, task management".

## Properties › Privacy policy

"Does this product access, collect or transmit personal information?" **Yes** (the student's university login, documents, grades
and mail, on their PC). Privacy policy URL:

```text
https://studium-autopilot.github.io/datenschutz/
```

The page must have its Windows section (unit U7) before the first submission: today it describes the iPhone app only.

## Properties › Support info

Website

```text
https://studium-autopilot.github.io/
```

Support contact info (a URL or an e-mail address)

```text
https://studium-autopilot.github.io/hilfe/
```

The help page answers for the iPhone (Dateien-App, Schlüsselbund); a Windows answer or two (where the documents are, eduVPN, the
demo) would help testers.

## Store listing › Product name

The reserved name, **Studium Autopilot** (Partner Center offers it in a drop-down; policy 10.1.1: no keywords in the name).

## Store listing › Description <!-- limit: 10000 -->

```text
Studium Autopilot bringt ILIAS, Alma und dein Semester auf deinen PC: Unterlagen, Stundenplan, Fristen, Noten, Lernen und dein Uni-Postfach in einem Fenster. Für die Studiengänge der Wirtschaftswissenschaft an der Universität Tübingen: Bachelor, Master, Lehramt und Nebenfach.

HEUTE
• Was heute ansteht: deine Woche mit Vorlesungen, Übungen und Räumen, die nächsten Fristen, Ausfälle und Raumwechsel, neue Unterlagen und was du heute lernst

UNTERLAGEN
• Lädt die Dateien deiner ILIAS-Kurse in einen echten Ordner auf deinem PC (Dokumente › Studium Autopilot), in derselben Ordnerstruktur wie in ILIAS
• Zeigt, was neu ist und wovon es eine neue Fassung gibt
• Öffnet PDFs und Office-Dateien mit dem Programm, das Windows dafür hat. Was du dort an einer Datei änderst, bleibt erhalten.

TERMINE
• Abgabefristen aus ILIAS, Prüfungen, Anmeldezeiträume und dein Stundenplan aus Alma
• Ein Monatskalender mit deinen Fristen, Uni-Terminen und Veranstaltungen

STUDIUM
• Module, Noten, ECTS und Orientierungsprüfung im Überblick
• Dein Studienverlauf und was dir noch fehlt
• Zielnote: welchen Schnitt du in den restlichen Modulen brauchst

LERNEN
• Karteikarten mit Wiederholung im richtigen Abstand
• Ein Lernplan pro Modul, der dir sagt, was heute dran ist

POSTFACH UND MENSA
• Dein Uni-Postfach: lesen, Anhänge öffnen, schreiben, antworten und weiterleiten
• Der Speiseplan der Mensen des Studierendenwerks

GUT ZU WISSEN
• ILIAS und Alma erreicht die App nur im Netz der Universität oder über eduVPN.
• Die Windows-App ist ein eigenes Gerät mit eigener Anmeldung und eigenen Daten. Mit der iPhone-App gleicht sie sich noch nicht ab; ein Abgleich ist geplant.
• Noch nicht in der Windows-App: Mitteilungen und Erinnerungen, die Suche im Text deiner Unterlagen, welche Seiten sich in einer neuen Fassung geändert haben, KI-Assistenten und eigene Dateien zu einem Modul.
• Ausprobieren ohne Uni-Login: Benutzername „demo“ mit einem beliebigen Passwort zeigt ein erfundenes Studium.

DEINE DATEN
• Die App speichert alles auf deinem PC und schickt nichts an uns: die Unterlagen im Ordner Dokumente, alles andere im Datenordner der App. Dein Uni-Passwort ist mit Windows verschlüsselt und nur für dein Windows-Konto lesbar.
• Die App verbindet sich nur mit den Servern der Universität (Uni-Login, ILIAS, Alma, Mail), dem Speiseplan des Studierendenwerks und unserer Webseite auf GitHub, von der sie öffentliche Termine und Kursdaten lädt. Kein Server dazwischen.
• Kein Konto bei uns, keine Werbung, kein Tracking.

Studium Autopilot ist ein privates Projekt eines Studenten und kein offizielles Angebot der Eberhard Karls Universität Tübingen.
```

## Store listing › What's new in this version <!-- limit: 1500 -->

Empty for the first submission: Microsoft says to leave it blank then (add-and-edit-store-listing-info, 2026-08-24).

## Store listing › Product features <!-- limit: 200 per line, 20 lines -->

One feature per line; the Store adds the bullets.

```text
Deine ILIAS-Unterlagen als echte Dateien unter Dokumente › Studium Autopilot, in derselben Ordnerstruktur wie in ILIAS
Neue Unterlagen und neue Fassungen auf einen Blick
Deine Woche aus Alma mit Ausfällen und Raumwechseln
Abgabefristen, Prüfungen und Anmeldezeiträume an einem Ort
Module, Noten, ECTS und Orientierungsprüfung
Karteikarten mit Wiederholung im richtigen Abstand und ein Lernplan pro Modul
Dein Uni-Postfach: lesen, schreiben, antworten und weiterleiten
Der Speiseplan der Mensen
Demo ohne Uni-Login: Benutzername „demo“
```

## Store listing › Screenshots <!-- limit: 200 per line, 10 lines -->

Desktop, in this order (`screenshots/`, README.md says why); one caption per screenshot, each line below is the caption of the
file with the same number:

```text
Dein Tag auf einen Blick: Fristen, Prüfung, ECTS, Note und deine Woche
Jedes Modul mit seinen ILIAS-Ordnern und was neu ist
Fristen, Uni-Termine und Veranstaltungen im Monat
Dein Studienverlauf bis zum Abschluss
Dein Lernplan für heute und die Woche
Dein Uni-Postfach
```

## Store listing › Store logos › 1:1 App tile icon (300 × 300)

`tile-300.png` (the app's icon at 300 × 300; README.md says how it is made).

## Store listing › Short description <!-- limit: 1000 -->

Shown at the top of the page; Microsoft shows the first 270 characters in some views, so this stays under that.

```text
Unterlagen aus ILIAS, Stundenplan aus Alma, Fristen, Noten, Lernen und dein Uni-Postfach in einem Fenster. Für die Wirtschaftswissenschaft an der Universität Tübingen. Ein privates Projekt, keine App der Universität.
```

## Store listing › Search terms <!-- limit: 40 per line, 7 lines -->

Policy 10.1.3: at most seven, relevant, no product titles but our own, so neither ILIAS nor Alma (the description names them).
Partner Center also takes at most 21 words across all terms (the MSI/EXE submission checklist and the MSIX page "Add additional
information", as `limits.mjs` quotes; `limits.mjs` doesn't count them): these are 8.

```text
Uni Tübingen
Wirtschaftswissenschaft
Stundenplan
Klausur
Karteikarten
ECTS
Vorlesungsfolien
```

## Store listing › Copyright and trademark info <!-- limit: 200 -->

This limit and the next are on Microsoft's submission checklist for MSI/EXE apps, the same Partner Center fields (`limits.mjs` names the page).

```text
© 2026 Philip Walter
```

## Store listing › Developed by <!-- limit: 255 -->

```text
Philip Walter
```

## Pricing and availability

Free, no in-app purchases. Markets: **Germany only**, as on the App Store (Philip, 09.11.), unless Philip wants more for the Windows
app. Audience of the first submission: **Private** (research › Updates, testers, timing: Public first makes Private impossible).
