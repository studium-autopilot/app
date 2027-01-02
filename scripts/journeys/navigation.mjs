/** The way around the app: ≡ and its rows, links and the way back, and the Windows app's keys. */
import { aria, expect, IPHONE, MENU, monday, tap } from "../journeys-args.mjs";

const IPAD = ["--viewport", "ipad"];
export const row = (name) => ["--tap-exact", name];
const key = (...names) => names.flatMap((name) => ["--key", name]);
const gone = (line) => ["--expect-aria-not", line];
const HEUTE = 'heading "Guten Tag';

/** From Heute through ≡ to a page and back: the page is the one the row names, without a ‹, and Heute lies under it. */
const thereAndBack = (label, heading = label) => [
  ...MENU,
  ...row(label),
  ...aria(`heading "${heading}"`),
  ...gone('button "Zurück"'),
  "--back",
  ...aria(HEUTE),
];

/** A link into the running app: its page, ≡ on it, and the way back. */
const linked = (path, heading) => [
  "--link",
  path,
  ...aria(`heading "${heading}"`, 'button "Seiten und Einstellungen"'),
  "--back",
];

export const journey = (id, covers, args, device = IPHONE) => ({
  id,
  area: "navigation",
  covers,
  args: [...monday("14:00"), ...device, ...args],
});

export const navigationJourneys = [
  journey(
    "nav",
    ["nav-list", "nav-active"],
    [
      "--route",
      "/mensa",
      ...MENU,
      ...aria(
        'button "Heute" - button "Termine" - button "Prüfungen" - button "Studium" - button "Lernplan" - button "Karteikarten, 13 Karten fällig": Karteikarten 13 - button "Postfach, 3 ungelesene Mails"',
        'button "Mensa" [pressed]',
        'button "Module 6, neue Dateien"',
      ),
      ...row("Heute"),
      ...aria(HEUTE),
    ],
  ),
  // Every row opens its page, and the way back leads to Heute.
  journey(
    "nav-rows-study",
    ["nav-list"],
    [
      ...thereAndBack("Termine"),
      ...thereAndBack("Prüfungen"),
      ...thereAndBack("Studium"),
      ...thereAndBack("Lernplan"),
      ...thereAndBack("Karteikarten, 13 Karten fällig", "Karteikarten"),
    ],
  ),
  journey(
    "nav-rows-campus",
    ["nav-list"],
    [
      ...thereAndBack("Postfach"),
      ...thereAndBack("Mensa"),
      ...thereAndBack("Kontakte & Orte"),
      ...thereAndBack("Einstellungen"),
    ],
  ),
  // The open page's own row brings it back to its top, and the page under it stays scrolled; from a page further in the row leads
  // to the page itself.
  journey(
    "nav-row-top",
    ["nav-active"],
    [
      "--route",
      "/studium",
      "--scroll",
      "150",
      ...MENU,
      ...row("Termine"),
      ...aria('heading "Termine"'),
      "--scroll",
      "600",
      ...expect("# scrollTop: 600"),
      ...MENU,
      ...row("Termine"),
      ...expect("# scrollTop: 0"),
      ...aria('heading "Termine"'),
      "--back",
      ...aria('heading "Studium"'),
      "--expect-not",
      "# scrollTop: 0",
      ...tap("B180"),
      ...aria('heading "B180 Jahresabschluss"'),
      ...MENU,
      ...row("Studium"),
      ...aria('heading "Studium"'),
    ],
  ),
  // The same menu as a popover, with the modules unfolded in it.
  journey(
    "nav-ipad",
    ["nav-list", "nav-modules"],
    [
      ...thereAndBack("Prüfungen"),
      ...thereAndBack("Einstellungen"),
      ...MENU,
      ...tap("Module"),
      ...row("S100 Mathe, 2 neue Dateien"),
      ...aria('heading "S100 Mathe"'),
      "--back",
      ...aria(HEUTE),
    ],
    IPAD,
  ),
  journey(
    "nav-modules",
    ["nav-modules"],
    [
      "--route",
      "/studium/B180",
      ...MENU,
      ...tap("Module"),
      ...aria('button "Module 6" [expanded]', 'button "B180 Jahresabschluss, 1 neue Datei" [pressed]'),
    ],
  ),
  // A link the app starts from opens over its page, that over Heute.
  journey(
    "nav-link-start",
    ["nav-links"],
    [
      "--route",
      "/studium/B180",
      ...aria('heading "B180 Jahresabschluss"'),
      "--back",
      ...aria('heading "Studium"'),
      "--back",
      ...aria(HEUTE),
    ],
  ),
  // A link into the running app opens over the page the student is on, and the way back leads there.
  journey(
    "nav-link-running",
    ["nav-links"],
    [
      "--route",
      "/termine",
      ...linked("/studium/B180", "B180 Jahresabschluss"),
      ...aria('heading "Termine"'),
      ...linked("/pruefungen", "Prüfungen"),
      ...aria('heading "Termine"'),
    ],
  ),
  journey(
    "nav-link-kinds",
    ["nav-links"],
    [
      ...linked("/postfach", "Postfach"),
      ...linked("/lernplan", "Lernplan"),
      ...linked("/unterlagen/neu", "Neue Unterlagen"),
      ...linked("/aenderungen", "Änderungen"),
      ...linked("/einstellungen/ki", "KI-Assistenten"),
      ...aria(HEUTE),
    ],
  ),
  // A page of ≡ opened by a link in another page has a way back in its head; opened from ≡ it has none, also after that.
  journey(
    "nav-exam-back",
    ["nav-links"],
    [
      ...tap("Nächste Prüfung"),
      ...aria('heading "Prüfungen"', 'button "Zurück"'),
      ...MENU,
      ...row("Prüfungen"),
      ...aria('heading "Prüfungen"'),
      ...gone('button "Zurück"'),
      "--back",
      ...aria(HEUTE),
      ...tap("Nächste Prüfung"),
      ...row("Zurück"),
      ...aria(HEUTE),
    ],
  ),
  // Kontakte's tile "Postfach" (on a phone under "Links") and Lernplan's row for the cards open a page of ≡ too, each with its
  // way back to where it was tapped.
  journey(
    "nav-page-links",
    ["nav-links"],
    [
      "--route",
      "/kontakte",
      "--tap-exact",
      "Links",
      ...tap("Postfach"),
      ...aria('heading "Postfach"', 'button "Zurück"'),
      ...row("Zurück"),
      ...aria('heading "Kontakte & Orte"'),
    ],
  ),
  journey(
    "nav-plan-cards",
    ["nav-links"],
    [
      "--route",
      "/lernplan",
      ...tap("Karteikarten"),
      ...aria('heading "Karteikarten"', 'button "Zurück"'),
      ...row("Zurück"),
      ...aria('heading "Lernplan"'),
    ],
  ),
  // Turning the device or making the window narrow keeps the page and the way back.
  journey(
    "nav-resize",
    ["nav-resize"],
    [
      "--route",
      "/studium",
      ...tap("B180"),
      "--resize",
      "ipad",
      ...aria('heading "B180 Jahresabschluss"', 'button "Seiten und Einstellungen"'),
      "--resize",
      "iphone-landscape",
      ...aria('heading "B180 Jahresabschluss"', 'button "Seiten und Einstellungen"'),
      "--resize",
      "iphone",
      ...aria('heading "B180 Jahresabschluss"'),
      "--back",
      ...aria('heading "Studium"'),
    ],
  ),
  // The programme changed to one the app doesn't have while a module lay under Einstellungen: the way back leads to one Heute.
  journey(
    "nav-programme-gone",
    ["nav-programme"],
    [
      "--route",
      "/studium/B180",
      ...tap("Überblick", "Modulinfo"),
      ...aria('heading "Modulinfo"'),
      ...MENU,
      ...row("Einstellungen"),
      ...tap("Deine Angaben", "Studiengang", "Mein Studiengang fehlt"),
      "--type",
      "Pharma",
      ...tap("Pharmazie", "Senden"),
      "--back",
      "--back",
      ...aria(HEUTE),
      ...MENU,
      ...gone('button "Prüfungen"'),
      ...row("Studium"),
      ...aria('heading "Studium"'),
      "--back",
      ...aria(HEUTE),
    ],
  ),
  // The Windows app's keys: Ctrl with a number a page in ≡'s order, as from ≡ without a ‹, with K the search; not while ≡ is open.
  journey(
    "nav-keys",
    ["nav-keys"],
    [
      "--desktop",
      ...key("Control+3"),
      ...aria('heading "Prüfungen"'),
      ...gone('button "Zurück"'),
      ...key("Control+9"),
      ...aria('heading "Kontakte & Orte"'),
      ...key("Control+k"),
      ...aria('heading "Suche"'),
      // Esc empties the field and leaves the focus there, so typing goes on; from the empty field it closes the page.
      ...key("s", "t", "Escape", "m"),
      ...aria('textbox "Module und Unterlagen suchen": m'),
      ...key("Escape"),
      ...aria('heading "Suche"'),
      ...key("Escape"),
      ...aria('heading "Kontakte & Orte"'),
      ...MENU,
      ...key("Control+4"),
      ...aria('button "Kontakte & Orte" [pressed]'),
      ...key("Escape", "Control+1"),
      ...aria(HEUTE),
    ],
    IPAD,
  ),
];
