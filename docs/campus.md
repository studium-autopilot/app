# Kontakte & Orte (`packages/core/src/campus`)

What a student looks for in the first semester, in one place: the offices with their hours and how to reach them, the
Fachbereich's pages for the studies, the buildings, the portals. The page is `screens/campus/ContactsScreen`.

## Data
Bundled with the app as typed data, because publishing a new file in the public `ecoba-daten` repo needs Philip's OK. Only what
the office's own page states is in it: an office whose page names no hours has none, a room the page doesn't give is left out.

## Left out, and why that is no regression
Obsidian's page "Kontakte & Links" also had these, which the app leaves out:
- **Exam dates and registration deadlines** come into the app through the central data (Termine, Prüfungen, Anmeldungen); the
  Prüfungsamt card's Webseite is the Fachbereich's page with them and the forms.
- **Webmail** is the Postfach.
- **The Gremien** (Studiengangbeauftragter, Studiendekan, Prüfungsausschuss) are on none of the pages the directory reads, are
  named per programme and change with the terms; a student's first address is the Studienfachberatung or the Prüfungsamt, both
  on the page.
- **The Studienfachberatung's whole team**: the page names who holds the Bachelor hours (on the card); the rest of the team is
  on its Webseite.
- **The wiwinews newsletter**: its list server didn't answer.
- **Instagram and the newsletter** are on hosts the app doesn't open (`CAMPUS_LINK_DOMAINS`); the Fachschaft's website is on
  the page.
- **Obsidian's own hints**, "Kupferbau: Hörsäle 21–25 für Klausuren, Hörsaal je Nachname" and "Morgenstelle: kaum WiWi-Lehre",
  are on none of the university's pages, so they can't be checked.
- **The table of regulations**: their rules are on Prüfungen ("Regeln") and Studium ("Regeln und Fristen"), each naming its source.
