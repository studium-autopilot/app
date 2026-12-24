/** The way around the app beside a page: an iPad's and the Windows app's sidebar, wide and narrow, and the Windows app's keys. */
import { aria, IPHONE, monday, nav, tap } from "../journeys-args.mjs";

const IPAD = ["--viewport", "ipad"];
const key = (...names) => names.flatMap((name) => ["--key", name]);
const gone = (line) => ["--expect-aria-not", line];

export const sidebarJourneys = [
  {
    // Every page and the student's modules stand in the sidebar; a module opened there keeps its own entry marked.
    id: "side-pages",
    area: "navigation",
    covers: ["nav-list", "nav-active", "nav-modules"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      ...aria('navigation "Seiten"', 'button "Karteikarten, 13 Karten fällig"', 'button "Einstellungen"'),
      ...nav("Suche"),
      ...aria('heading "Suche"'),
      ...nav("Prüfungen"),
      ...aria('heading "Prüfungen"'),
      ...gone('button "Zurück"'),
      ...nav("B180 Jahresabschluss"),
      ...aria('heading "B180 Jahresabschluss"'),
      ...nav("Studium"),
      ...aria('heading "Studium"'),
      ...tap("Module ausblenden"),
      ...gone('button "B180 Jahresabschluss, 1 neue Datei"'),
      ...tap("Module einblenden"),
      ...aria('button "B180 Jahresabschluss, 1 neue Datei"'),
    ],
  },
  {
    // A module's new files stand at its entry and leave it once they are marked read.
    id: "side-counts",
    area: "navigation",
    covers: ["nav-counts"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      ...aria('button "S100 Mathe, 2 neue Dateien"'),
      ...nav("B180 Jahresabschluss"),
      ...tap("1 neue Unterlage", "Alle als gelesen markieren"),
      ...gone('button "B180 Jahresabschluss, 1 neue Datei"'),
      ...aria('button "B180 Jahresabschluss"'),
    ],
  },
  {
    // Narrow it keeps every page, named under its symbol, and the page stays open; what waits is still said.
    id: "side-narrow",
    area: "navigation",
    covers: ["nav-list"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      "--route",
      "/studium/B180",
      ...tap("Schmale Seitenleiste"),
      ...aria('heading "B180 Jahresabschluss"', 'button "Karteikarten, 13 Karten fällig"'),
      ...nav("Mensa"),
      ...aria('heading "Mensa"', 'button "Breite Seitenleiste"'),
    ],
  },
  {
    // A window drawn narrow gets the bar, wide again the sidebar, and the page stays open with its way back.
    id: "side-resize",
    area: "navigation",
    covers: ["nav-tabs"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      ...nav("Studium"),
      ...tap("B180"),
      ...aria('heading "B180 Jahresabschluss"', 'navigation "Seiten"'),
      "--resize",
      "ipad-narrow",
      ...aria('heading "B180 Jahresabschluss"', 'tab "Studium" [selected]'),
      "--resize",
      "ipad",
      ...aria('heading "B180 Jahresabschluss"', 'navigation "Seiten"'),
      "--back",
      ...aria('heading "Studium"'),
    ],
  },
  {
    // A page opened from Mehr stays open once the window is wide, and there Einstellungen opens without it; opened from the
    // sidebar, it leads to Mehr once the window is narrow.
    id: "side-listed",
    area: "navigation",
    covers: ["nav-tabs"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      "--resize",
      "ipad-narrow",
      ...nav("Mehr"),
      "--tap-exact",
      "Mensa",
      ...aria('heading "Mensa"'),
      "--resize",
      "ipad",
      ...aria('navigation "Seiten"', 'heading "Mensa"'),
      ...nav("Einstellungen"),
      ...aria('heading "Einstellungen"'),
      ...gone('heading "Mensa"'),
      ...nav("Mensa"),
      ...aria('heading "Mensa"'),
      ...gone('button "Zurück"'),
      "--resize",
      "ipad-narrow",
      "--tap-exact",
      "Zurück",
      ...aria('heading "Mehr"'),
    ],
  },
  {
    // On its side a phone has the five tabs beside the page, and Mehr is the list with Postfach, not a topic beside it.
    id: "side-phone",
    area: "navigation",
    covers: ["nav-list"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...nav("Mehr"),
      "--resize",
      "iphone-landscape",
      ...aria('heading "Mehr"', 'button "Postfach"', 'button "Mensa"', 'tab "Mehr" [selected]'),
      "--tap-exact",
      "Mensa",
      ...aria('heading "Mensa"', 'button "Zurück"'),
    ],
  },
  {
    // The Windows app's keys: Ctrl with a number a page in the sidebar's order, with K the search, with B the sidebar's width.
    id: "side-keys",
    area: "navigation",
    covers: ["nav-keys"],
    args: [
      ...monday("14:00"),
      ...IPAD,
      "--desktop",
      ...key("Control+3"),
      ...aria('heading "Prüfungen"'),
      ...key("Control+b"),
      ...aria('button "Breite Seitenleiste"'),
      ...key("Control+4"),
      ...aria('heading "Studium"'),
      ...tap("B180"),
      ...aria('heading "B180 Jahresabschluss"'),
      ...key("Escape"),
      ...aria('heading "Studium"'),
      ...key("Control+k"),
      ...aria('heading "Suche"'),
      ...key("Escape"),
      ...aria('heading "Studium"'),
    ],
  },
];
