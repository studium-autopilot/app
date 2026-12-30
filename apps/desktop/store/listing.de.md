# Microsoft Store listing (German)

What Philip pastes into Partner Center, field by field, in the order the submission asks for them. Each field's text is the code
block under its heading; the limit in the heading's comment is Microsoft's, and `node apps/desktop/store/limits.mjs` checks every
block against it. Field names are Partner Center's (English UI).

The text follows the App Store's (same promise, same section names), but every claim is about the Windows app as it is: where the
iPhone app does more (notifications, widgets, search in documents, changed pages, AI assistants, sync), the text leaves it out or
says under GUT ZU WISSEN that the Windows app lacks it.

## Properties › Category

Primary **Education**, subcategory **Study aids**; secondary category **Productivity**. Microsoft's table (categories-and-subcategories,
2026-05-27) lists Education with "exam preparation, study-aids" as examples; Productivity has "calendar management, task management".

## Properties › Privacy policy

"Does this product access, collect or transmit personal information?" **Yes** (the student's university login, documents, grades
and mail, on their PC). Privacy policy URL:

```text
https://studium-autopilot.github.io/datenschutz/
```

## Properties › Support info

Website

```text
https://studium-autopilot.github.io/
```

Support contact info (a URL or an e-mail address)

```text
https://studium-autopilot.github.io/hilfe/
```

## Store listing › Product name

The reserved name, **Studium Autopilot** (Partner Center offers it in a drop-down; policy 10.1.1: no keywords in the name).

## Store listing › Description <!-- limit: 10000 -->

```text
Studium Autopilot holt ILIAS, Alma und dein Uni-Postfach in ein Fenster auf deinem PC, mit einem Login. Neue Folien liegen schon sortiert in deinem Ordner, und du siehst auf einen Blick, was heute ansteht, welche Frist als Nächstes kommt und was dir bis zum Abschluss fehlt.

Für Studierende der Universität Tübingen, mit den Studienregeln vieler Studiengänge: Wirtschaftswissenschaft, Informatik, Psychologie, die Naturwissenschaften und weitere, im Bachelor, Master, Lehramt und Nebenfach.

EIN LOGIN FÜR ALLES
• Heute zeigt, was ansteht: Vorlesungen und Übungen mit Raum, Ausfälle und Raumwechsel, die nächsten Fristen, neue Unterlagen und was du heute lernst
• Dein Uni-Postfach mit allen Ordnern: lesen, suchen, Anhänge öffnen, schreiben, antworten und weiterleiten
• Der Speiseplan der Mensen des Studierendenwerks

UNTERLAGEN
• Lädt die Dateien deiner ILIAS-Kurse in einen echten Ordner (Dokumente › Studium Autopilot), in derselben Ordnerstruktur wie in ILIAS
• Zeigt, was neu ist und wovon es eine neue Fassung gibt
• Öffnet PDFs und Office-Dateien in dem Programm, das du dafür nutzt. Was du dort änderst, bleibt erhalten.

FRISTEN UND PRÜFUNGEN
• Abgabefristen aus ILIAS, Prüfungen, Anmeldezeiträume und dein Stundenplan aus Alma
• Alle Prüfungen des Semesters auf einer Seite: wann die Anmeldung läuft und wo du schon angemeldet bist
• Ein Monatskalender mit Fristen, Uni-Terminen und Veranstaltungen

STUDIUM UND LERNEN
• Module, Noten, ECTS und Orientierungsprüfung im Überblick, bis zum Abschluss
• Dein Studienverlauf, was dir noch fehlt und welchen Schnitt du in den restlichen Modulen brauchst
• Ein Lernplan pro Modul, der dir sagt, was heute dran ist
• Karteikarten mit Wiederholung im richtigen Abstand, auch ganz mit der Tastatur

FACHSCHAFT, INITIATIVEN, UNI
• Termine von Fachschaft, Initiativen, Career Service und weiteren Gruppen an einem Ort
• Du wählst, wem du folgst

DEINE DATEN
• Alles liegt auf deinem PC, nichts davon geht an uns. Dein Uni-Passwort ist mit Windows verschlüsselt und nur für dein Windows-Konto lesbar.
• Die App meldet sich direkt bei der Universität an, ohne Server dazwischen. Sonst lädt sie nur den Speiseplan des Studierendenwerks und öffentliche Termine und Kursdaten von unserer Webseite.
• Kein Konto, keine Werbung, kein Tracking.

GUT ZU WISSEN
• ILIAS und Alma sind nur im Netz der Universität oder über eduVPN erreichbar.
• Ohne Uni-Login ausprobieren: Der Benutzername „demo“ mit einem beliebigen Passwort zeigt ein erfundenes Studium.
• Mitteilungen, KI-Assistenten, die Suche im Text deiner Unterlagen und den Abgleich mit iPhone und iPad hat die Windows-App noch nicht.

Studium Autopilot ist ein privates Projekt eines Studenten und kein offizielles Angebot der Eberhard Karls Universität Tübingen.
```

## Store listing › What's new in this version <!-- limit: 1500 -->

For 1.0.10, against 1.0.7, the version before it in the Store:

```text
Version 1.0.10 macht aus dem Postfach ein richtiges Mailprogramm und kennt viel mehr Studiengänge.

• Postfach: alle Ordner, Suche, Entwürfe, Unterhaltungen am Stück, Bilder in Mails und „Rückgängig“ nach jedem Verschieben
• Studienregeln für viele weitere Studiengänge, auch für Lehramt, Haupt- und Nebenfach
• Heute sagt dir, wenn du für eine Prüfung noch nicht angemeldet bist
• Module öffnen direkt mit ihren ILIAS-Ordnern, und Unterlagen laden schneller
• Mensa: der ganze Speiseplan, auch mit Schließtagen
• Viele kleine Verbesserungen und Fehlerbehebungen
```

## Store listing › Product features <!-- limit: 200 per line, 20 lines -->

One feature per line; the Store adds the bullets.

```text
ILIAS-Unterlagen als echte Dateien, sortiert wie in ILIAS
Neue Unterlagen und neue Fassungen auf einen Blick
Stundenplan aus Alma mit Ausfällen und Raumwechseln
Abgabefristen, Prüfungen und Anmeldezeiträume an einem Ort
Module, Noten und ECTS bis zum Abschluss
Lernplan pro Modul und Karteikarten
Uni-Postfach mit Ordnern, Suche und Entwürfen
Speiseplan der Mensen
Demo ohne Uni-Login: Benutzername „demo“
```

## Store listing › Screenshots <!-- limit: 200 per line, 10 lines -->

Desktop, in this order (`screenshots/`, made by `shoot.mjs`); one caption per screenshot, each line below is the caption of the file
with the same number. The words belong here: Microsoft wants no marketing text inside the pictures (`frame.mjs`).

```text
Dein Tag auf einen Blick: nächste Frist, nächste Prüfung und deine Woche mit Ausfällen und Raumwechseln
Neue Folien sind schon geladen und liegen in den Ordnern, die du aus ILIAS kennst
Alle Prüfungen: wann die Anmeldung läuft und wo du schon angemeldet bist
Fristen, Uni-Termine und Veranstaltungen in einem Kalender
Gesamtnote, ECTS und jedes Modul, vom ersten Semester bis zum Abschluss
Dein Lernplan sagt dir, was heute dran ist
Karteikarten, die im richtigen Abstand wiederkommen
Dein Uni-Postfach, gleich neben allem anderen
```

## Store listing › Store logos › 1:1 App tile icon (300 × 300)

`tile-300.png` (the app's icon at 300 × 300). Poster and box art are for games only.

## Store listing › Trailers and additional assets › 16:9 Super hero art

`hero-3840x2160.png` (`frame.mjs` draws it). Without it the Store's featured layouts have no picture of the app.

## Store listing › Short description <!-- limit: 1000 -->

Shown at the top of the page; Microsoft shows the first 270 characters in some views, so this stays under that.

```text
Neue Folien schon sortiert, jede Frist im Blick, jede Note bis zum Abschluss: ILIAS, Alma und dein Uni-Postfach in einem Fenster. Für Studierende der Universität Tübingen. Ein privates Projekt, keine App der Universität.
```

## Store listing › Search terms <!-- limit: 40 per line, 7 lines -->

Policy 10.1.3: at most seven, relevant, no product titles but our own, so neither ILIAS nor Alma (the description names them).
Partner Center also takes at most 21 words across all terms (the MSI/EXE submission checklist and the MSIX page "Add additional
information", as `limits.mjs` quotes; `limits.mjs` doesn't count them): these are 8.

```text
Uni Tübingen
Studium
Stundenplan
Klausur
Karteikarten
Lernplan
ECTS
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
