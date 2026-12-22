# Kontakte & Orte (`packages/core/src/campus`)

What a student looks for in the first semester, in one place (feature list no. 22): the offices with their hours and how to
reach them, the Fachbereich's pages for the studies, the buildings, the portals. The page is `screens/campus/ContactsScreen` (`docs/screens.md` → Kontakte & Orte).

## Data
Bundled with the app as typed data (`contacts.ts`, `links.ts`, `places.ts`), because publishing a new file in the public `ecoba-daten` repo
needs Philip's OK. Every entry names its page (`source.url`) and the day it was checked there (`source.checked`); the page shows
the oldest of these days. Only what the office's own page states is in it: an office whose page names no hours has none, a room
the page doesn't give is left out. The portals keep the order of Obsidian's page "Kontakte & Links". A student sees only the
hours, people and pages for their own degree, and a department's offices, buildings and pages (`department`) only in its own
programmes: a student of another department gets the university's (`campusDirectory`).

**Links** pass `isAllowedLink` with `CAMPUS_LINK_DOMAINS`: the university, verified Fachschaft websites (exact subdomains only
on multi-tenant hosts, never bare `wordpress.com` or `github.io`), the Studierendenwerk and the booking services used by
Studienfachberatungen. The test checks every bundled link; the page checks again before opening one. Maps, mail and phone links
are built by the app (`contactText.ts`).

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
