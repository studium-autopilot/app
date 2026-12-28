/**
 * The sign-in pages students see when an AI app connects: the code form and the error pages (the wait for the app's answer and
 * the app's link opened in a browser are `approvalPages.ts`). The requesting client's host is the one large thing on the page,
 * since it is the defence against code phishing: a student about to type a code for "evil.example" should see it before
 * anything else. Frame, style and headers: `pageFrame.ts`.
 */
import type { HttpResponse, PageError, PageView } from "@studium-autopilot/connector";
import { approvalPage } from "./approvalPages";
import { asking, esc, html, ownPage, respond } from "./pageFrame";

/**
 * Everything the app sends, in few words: the app's consent says it at length before anything leaves the phone
 * (`apps/mobile/src/screens/settings/consentText.ts`), and its test holds this page to each of its phrases. Not that the client may
 * send a deck: the page shows before the code names a link, and only a link whose app announced decks, after its student saw the
 * consent say so, lets a client send one (docs/connector.md); for any other link the sentence would be false. What it may
 * change is said with that same condition, so it stays true for every link, 1.0.0's included, and so are the documents' text, which
 * a link sends only from consent 5, and the cards' own text, from consent 8 (docs/connector.md).
 */
const READS =
  "Es liest: Studiengang und Fachsemester, Module mit Status, Noten und ECTS, Fortschritt im Studium, Stundenplan mit Ausfällen und " +
  "Raumänderungen, Termine, Fristen, Prüfungen und Anmeldungen, auch Inoffizielles aus dem Semester-Chat, To-dos, Lernplan mit " +
  "Kapiteln, Haken und „Alles verstanden nach“, wie viele Karteikarten fällig sind, je Stapel mit Namen, Karten nach Lernstand, " +
  "ob pausiert, " +
  "Gelerntes und Gewusstes der letzten 7 und 30 Tage, wie viel du behältst, schwierige Karten und wann zuletzt gelernt, und, sobald " +
  "die App dir das gesagt hat, den Text deiner Karten und wie gut jede sitzt. Aus ILIAS: " +
  "Titel neuer und geänderter Unterlagen mit ihrem Kursordner, Titel anderer neuer Einträge wie Foren oder Tests und kurze Auszüge " +
  "geänderter Kursseiten, und, sobald die App dir das gesagt hat, den Text der geladenen PDF-Unterlagen (die neuesten, bis 3 MB). " +
  "Dazu, wann die App zuletzt aktualisiert hat, ob dabei etwas schiefging und ob die Uni-Anmeldung klappt. " +
  "Ändern kann es nur Haken und „Alles verstanden nach“ in deinem Lernplan und deine Kartenstapel mit ihren Karten, und erst, wenn " +
  "die App dir das gesagt hat; die App zeigt dir jede Änderung mit „Rückgängig“.";

/**
 * What the page says first: the reading list in one line and the one thing that can change. Students skipped the list as a wall
 * of text (Philip, 08.12.), so it stands folded under it, whole, as the app's consent holds it to (`READS`).
 */
const SUMMARY =
  "Es sieht dein Studium, wie die App es kennt: Module und Noten, Stundenplan, Termine und Fristen, To-dos, Lernplan, Karteikarten " +
  "und Neues aus ILIAS. Ändern kann es höchstens Haken in deinem Lernplan und deine Karteikarten; die App zeigt jede " +
  "Änderung mit „Rückgängig“.";

const ERRORS: Readonly<Record<Exclude<PageError, "full">, string>> = {
  "unknown-client": "Diese Anwendung hat sich nicht ausgewiesen. Starte das Verbinden im Assistenten neu.",
  "bad-redirect": "Die Anfrage passt nicht zu der Anwendung, die sie stellt. Gib hier keinen Code ein.",
  "bad-request": "Die Anfrage ist unvollständig. Starte das Verbinden im Assistenten neu.",
  expired:
    "Diese Anmeldung ist abgelaufen oder gehört zu einem anderen Browser. Starte das Verbinden im Assistenten neu.",
  unlinked: "Die Verbindung wurde in der App gerade gelöscht. Verbinde die App neu und hol dir dort einen neuen Code.",
  internal: "Etwas ist schiefgegangen. Hol dir in der App einen neuen Code und versuch es noch einmal.",
};

/** Numbers up to twelve in words, as German writes them; a link's own cap (docs/connector.md) may be larger. */
const WORDS: Readonly<Record<number, string>> = {
  2: "zwei",
  3: "drei",
  4: "vier",
  5: "fünf",
  6: "sechs",
  7: "sieben",
  8: "acht",
  9: "neun",
  10: "zehn",
  11: "elf",
  12: "zwölf",
};

// A tombstone holds a place until the app shows it, so "three connected" could be false: the page sends the student to the app.
const full = (places: number) =>
  `Es sind schon ${WORDS[places] ?? places} Verbindungen eingetragen, beendete mitgezählt. Öffne die App unter Einstellungen › KI-Assistenten: Dort entfernst du beendete Verbindungen oder trennst eine, die du nicht mehr brauchst. Dann versuch es noch einmal.`;

function consent(view: Extract<PageView, { kind: "consent" }>): HttpResponse {
  const wrong = view.wrongCode
    ? `<p class="error">Der Code stimmt nicht oder ist abgelaufen. Schau in der App nach und gib ihn noch einmal ein.</p>`
    : "";
  // A known client may be approved in the app: that is the way the page offers first, the code the other. On a phone the page
  // script opens the app with the tap itself and goes on to the wait page (`pageScript.ts`); without it the link goes there.
  const approve = view.approve
    ? `<a class="button" href="${esc(view.approve.wait)}" data-open="${esc(view.approve.open)}">In der App bestätigen</a>`
    : "";
  const body =
    asking(view.client, view.redirectHost) +
    `<p>${SUMMARY}</p><details><summary>Alles, was es liest</summary><p>${READS}</p></details>` +
    `<p class="note">Gib den Code nur ein, wenn du selbst gerade auf „Verbinden“ getippt hast. Studium Autopilot fragt nie per Mail, Chat oder Telefon nach diesem Code.</p>` +
    approve +
    `<form method="post" action="/authorize"><input type="hidden" name="session" value="${esc(view.session)}">` +
    `<label for="code">${view.approve ? "Oder mit dem Code aus der App" : "Code aus der App"}</label>${wrong}` +
    `<input id="code" name="code" required maxlength="20" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false"${view.approve ? "" : " autofocus"}>` +
    `<button type="submit"${view.approve ? ' class="secondary"' : ""}>Verbinden</button></form>` +
    ownPage(view.client);
  return respond(200, html("Verbinden – Studium Autopilot", body), view.formAction);
}

export function renderPage(view: PageView): HttpResponse {
  if (view.kind === "consent") return consent(view);
  if (view.kind === "approval-wait" || view.kind === "approval-open") return approvalPage(view);
  const text = view.reason === "full" ? full(view.places) : ERRORS[view.reason];
  return respond(
    400,
    html(
      "Verbinden nicht möglich – Studium Autopilot",
      `<h1>Verbinden nicht möglich</h1><p class="error">${esc(text)}</p>`,
    ),
  );
}
