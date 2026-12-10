# Microsoft Store listing

What Philip pastes and uploads in Partner Center for the Windows app (docs/desktop.md). Nothing here is sent anywhere by a script.

- `listing.de.md`: category, privacy and support links, description, product features, screenshot captions, short description,
  search terms, copyright, pricing and audience. `node apps/desktop/store/limits.mjs` checks each text against its Store limit.
- `certification-notes.md`: the notes for Microsoft's testers (the demo login, step by step) and the reason for `runFullTrust`.
- `iarc.md`: draft answers to the age-rating questionnaire.
- `screenshots/`: the desktop screenshots, in upload order. `tile-300.png`: the 1:1 app tile icon.

## Screenshots: what and why in this order

The Store shows them as a row that starts with the first, and a visitor sees the first two before scrolling it, so those two have
to sell the app to a student who has never heard of it; the rest prove the details.

1. **Heute:** the whole promise in one picture: the next deadline, the next exam, ECTS, the grade, the semester's weeks and this
   week's timetable with a cancelled lecture and a moved room, beside the deadline list and the notices of what changed. A student
   recognises their own week. Scrolled to the cards, past the greeting: from the top the window cut the notices' row under
   "Aktualisieren" and ≡.
2. **A module (S100 Mathe):** the ILIAS folders exactly as in ILIAS, "1 neu" on two of them, and "Neu und geändert": the reason most
   students install it, never again clicking through ILIAS for new slides.
3. **Termine:** a month with deadlines, an exam, university dates, events and the Christmas break in one calendar, and under it
   today's dates with one the student added. December, not today's November: the bundled public data's November names companies
   and foundations (event partners, scholarships), December doesn't. The added deadline ("Bücher in der UB verlängern") makes
   today's list long enough that "Aktualisieren" floats over the gap before "Später", not over a date.
4. **Studium:** the path to the degree, ECTS and the Orientierungsprüfung, with "Semester als Spalten" open: each semester's
   modules and grades, so "Aktualisieren" floats beside the legend, not over the module list.
5. **Lernplan:** what to learn today and this week, flashcards due.
6. **Postfach:** the university mailbox, so the whole of the study sits in one window.

All six are the Windows app itself, not the web harness (its desktop look: "Aktualisieren" beside ≡), in demo mode, light, default
text size, in a 1536 × 864 window (a 1920 × 1080 laptop at 125 %), at the screen's scale: 3072 × 1728 on a 200 % display. The Store
takes 1366 × 768 up to 3840 × 2160. Each passes the text-fit probe and the framing check (`framing.mjs`: no text or icon under
"Aktualisieren", ≡ or another floating control, a button or link positioned absolutely or fixed outside every scroll view; not
toasts or other overlays that are no control) before it is taken. The demo student and their courses, grades, mail and documents
are invented (`docs/demo.md`). The dates the university and its groups publish are the demo's bundled snapshot of the real public
data (`packages/demo/data/central-v1/`): Heute's deadline list and Termine show some of them.

## Making them again

After a design change, from a checkout with `npm ci` done, on a PC with 1 GB of memory free:

```
npm run build -w apps/desktop -- --web
node apps/desktop/store/shoot.mjs --profile D:\sa-store-profile
node apps/desktop/store/shoot.mjs --profile D:\sa-store-login --demo-login D:\sa-store-login-shots
```

The first writes `screenshots/` and `tile-300.png` and exits 1 when a text on a screen is cut, or lies under a floating control
wherever the screen's framing may go (`SCREENS` in `shoot.mjs`: what each screen opens first and how far it may scroll; it takes
the first place where nothing is covered and no line is cut by the window's or a scroll view's edge, else the first where nothing
is covered, and prints the cut lines; a line an `overflow: hidden` box cuts isn't looked for); the second types the certification notes' demo steps into a first start, one picture per step, and exits 1 unless Heute
shows the demo. Each takes an empty folder for its throwaway profile and deletes it afterwards, so the real
`%APPDATA%\Studium Autopilot` and `Documents\Studium Autopilot` stay untouched. The demo login's Heute greets by the time of day ("Guten Morgen" before noon).

`tile-300.png` is `apps/mobile/assets/icon.png` scaled down by Electron (`nativeImage`, best quality). The package's own tile
images are the `appx` build's, generated from the same icon.
