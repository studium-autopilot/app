// The iPad's App Store images (scripts/store-shots.mjs): the iPhone's story and words (store-content.mjs), composed for a 3:4
// canvas. The whole iPad stays in view, our cards are sized like the iPad's own panels and break out of one side of the frame,
// and lifted pieces grow only a little, so nothing reaches past the canvas.
//
// Shots: sim-shots.yml with -f device='iPad Pro 13-inch (M5)' -f appearance=light -f more='--wait 45' \
//   -f routes='heute=/,ki=/ki-assistent,termine=/termine,modul=/studium/B180::tap=Vorlesungsfolien,pruefungen=/pruefungen,studium=/studium'
//
// IPAD_MEASURED holds row borders in points, read off those shots: a card starts and ends on one, so none cuts a row.
import { chat, filesApp, groupWeek, HEADLINES, LOGIN_ITEMS, LOGIN_LABEL, notes } from "./store-content.mjs";

export const IPAD_MEASURED = {
  // Over the empty foot of the assistant sheet (its last row ends at 819) and the dimmed Heute below it, clear of the headline.
  ki: { from: 880, w: 640, side: "right", out: 70 },
  // Over Termine's "Später" list, from its top to the border below Problem Set 3.
  termine: { from: 821, to: 1267, w: 660, side: "left", out: 70 },
  // B180's Unterlagen card with Vorlesungsfolien open (312 to 711), lifted by 6 % into the gaps above and below it; the same
  // slides in Files below it, where the screen is empty.
  modul: { piece: { x: 20.5, y: 311.5, w: 991, h: 399.5 }, coverTop: 299.5, coverBottom: 723 },
  files: { from: 800, w: 700, side: "left", out: 70 },
  // From the top of the registration card to the border below B180.
  pruefungen: { from: 101, to: 407, w: 620, side: "right", out: 70 },
  // The whole semester path card (101 to 509), lifted by 8 %.
  studium: { piece: { x: 20.5, y: 101, w: 991, h: 408 }, coverTop: 84.5, coverBottom: 525.5 },
};

const hl = (f, id, align) => f.headline(...HEADLINES[id], align);

export const IPAD_IMAGES = {
  "01-ein-login": [
    "hero",
    (f) => `${hl(f, "01-ein-login", "center")}${f.device("heute")}${f.dock(LOGIN_LABEL, LOGIN_ITEMS)}`,
  ],
  "02-ki": ["bottom", (f, m) => `${f.device("ki")}${f.card(chat({ who: false }), m.ki)}${hl(f, "02-ki")}`],
  "03-gruppen": ["top", (f, m) => `${hl(f, "03-gruppen")}${f.device("termine")}${f.card(groupWeek(), m.termine)}`],
  "04-unterlagen": [
    "bottom",
    (f, m) =>
      `${f.device("modul")}${f.lift("modul", m.modul.piece, m.modul)}${f.card(filesApp(), m.files)}${hl(f, "04-unterlagen")}`,
  ],
  "05-fristen": [
    "top",
    (f, m) =>
      `${hl(f, "05-fristen")}${f.device("pruefungen")}${f.stack(notes(), m.pruefungen.from, m.pruefungen.to, { blur: false, ...m.pruefungen })}`,
  ],
  "06-studium": [
    "bottom",
    (f, m) => `${f.device("studium")}${f.lift("studium", m.studium.piece, m.studium)}${hl(f, "06-studium")}`,
  ],
};
