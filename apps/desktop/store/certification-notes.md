# Notes for certification

Two fields of the first submission. English, since Microsoft's testers read it. The demo steps are the ones
`node apps/desktop/store/shoot.mjs --profile <empty folder> --demo-login <out folder>` types into a first start and photographs.
They ran from source with a fresh profile; that the packaged Store build enters the demo by the user name alone is unit U5b's
install check.

## Submission options › Notes for certification <!-- limit: 2000 -->

```text
Studium Autopilot is for students of the economics and business programmes at the University of Tübingen (Germany). It signs in to the university's systems (ILIAS, Alma, university mail) with the student's own university login, which we cannot share, and ILIAS and Alma answer only inside the university network or over the university's VPN (eduVPN). The app has a built-in demo mode for testing, which needs no account of yours or ours:

1. Start the app. On the first screen, click "Los geht’s".
2. On "Was studierst du?", type Economics and Business into the search field, click "B.Sc. Economics and Business Administration", then "Weiter".
3. Click "Weiter" on each of the next steps ("Wann hast du angefangen?", "Welche Variante?", "Über dich", "Was interessiert dich?", "Hier landen deine Unterlagen"). The preselected answers are fine.
4. On the last step, "Mit der Uni verbinden", enter the user name demo and any password (for example demo), then click "Verbinden".
5. The app shows "Heute" for an invented student: courses, documents, deadlines, the week's timetable, grades, flashcards and a mailbox. The sidebar on the left lists every page. Every university server is simulated inside the app; in demo mode it connects nowhere. Its documents are real files in Documents\Studium Autopilot.
6. To start over: Einstellungen (in the sidebar) › Uni-Login › "Demo beenden".

The app is a private project, not an official app of the University of Tübingen, and says so in its listing. It has no account system, no ads, no tracking and no server of its own: outside the demo it talks only to the university's servers, the student union's meal plans and our public website on GitHub (published dates and course data).
```

## Packages › Restricted capabilities (`runFullTrust`) <!-- limit: 2000, assumed: no page gives this field's limit -->

The package declares one restricted capability, `runFullTrust`, which electron-builder's `appx` target writes for every Electron
app. Check the built `AppxManifest.xml` for no other before submitting (unit U5a's package).

```text
Studium Autopilot is a Win32 desktop app built with Electron, packaged as MSIX. runFullTrust is the capability every packaged Electron app needs to start its desktop process. The app uses it to save the student's course documents as real files in Documents\Studium Autopilot, to open them with the program Windows has for their type, and to connect over TLS to the university's servers. It declares no other restricted capability.
```

## What the tester doesn't need

- **No account of theirs:** the demo needs no Microsoft, university or Studium Autopilot account, and the app has no sign-up.
- **No network setup:** the demo runs offline; eduVPN matters only for a real university login.
