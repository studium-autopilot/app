/** The catalog's settings screens (`screens.mjs`): Einstellungen, its topics and sheets, the first start and the widgets. */
const screen = (id, area, what, ...args) => ({ id, area, what, args });
const route = (path) => ["--route", path];

const TOPICS = [
  ["angaben", "Deine Angaben"],
  ["quellen", "Quellen und Interessen"],
  ["mitteilungen", "Mitteilungen"],
  ["uni-login", "Uni-Login"],
  ["ki", "KI-Assistenten"],
  ["daten", "Unterlagen und Daten"],
  ["darstellung", "Darstellung"],
  ["ueber", "Über die App"],
];

export const SETTINGS_SCREENS = [
  screen("einstellungen", "einstellungen", "Einstellungen", ...route("/einstellungen")),
  ...TOPICS.map(([id, title]) => screen(`einstellungen-${id}`, "einstellungen", `Einstellungen › ${title}`, ...route(`/einstellungen/${id}`))),
  screen("vorname", "einstellungen", "Vorname", ...route("/vorname")),
  screen("uni-login", "einstellungen", "Uni-Login sheet", ...route("/uni-login")),
  screen("studiengang", "einstellungen", "Studiengang", ...route("/studiengang")),
  screen("urlaubssemester", "einstellungen", "Urlaubssemester", ...route("/urlaubssemester")),
  screen("quellen", "einstellungen", "Quellen", ...route("/quellen")),
  screen("lizenzen", "einstellungen", "Lizenzen", ...route("/lizenzen")),
  screen("aktualisierungen", "einstellungen", "Aktualisierungen", ...route("/aktualisierungen")),
  screen("wunsch", "einstellungen", "Fehlt etwas?", ...route("/wunsch?kind=feature")),
  screen("ki-assistent", "einstellungen", "Linking an AI assistant", ...route("/ki-assistent")),
  screen("eigener-server", "einstellungen", "Eigener Server", ...route("/eigener-server")),
  screen("abgleich", "einstellungen", "Über unseren Server abgleichen", ...route("/abgleich")),
  // First start: without the demo, its route is the page's own address.
  screen("einrichtung", "einrichtung", "First start", "--no-demo", ...route("/einrichtung")),
  // Widgets, drawn by the web stand-ins (text and placement; the Mac shows SwiftUI's look).
  screen("widgets", "widgets", "Home screen widgets", ...route("/debug-widgets?part=widgets")),
  screen("widgets-woche", "widgets", "The week widget", ...route("/debug-widgets?part=week")),
  screen("widgets-sperrbildschirm", "widgets", "Lock screen widgets", ...route("/debug-widgets?part=lock")),
];
