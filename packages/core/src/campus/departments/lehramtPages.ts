/**
 * Pages, buildings and libraries for Philologisches Seminar (Latein), Katholisch-Theologische Fakultät and Zentrum für
 * Islamische Theologie, the two theologies with all their degrees.
 */
import type { Place, Portal, Source } from "../types";
import { EVTHEOL, PHIL, ZPA_PHIL, ZPA_WISO, deptLink, deptPlace, deptPortal, slots, tuebingen } from "./helpers";

const CHECKED = "2026-12-29";
/** The theologies' pages, read again for the degrees beside the Lehramt. */
const THEOLOGIES_CHECKED = "2027-01-02";
const KLASSPHIL = `${PHIL}/altertums-und-kunstwissenschaften/philologisches-seminar`;
const KATHTHEOL = "https://uni-tuebingen.de/fakultaeten/katholisch-theologische-fakultaet";
const ZITH = "https://uni-tuebingen.de/fakultaeten/zentrum-fuer-islamische-theologie";

const readToday = <Entry extends { department?: string; source: Source }>(entry: Entry): Entry => ({
  ...entry,
  source: {
    ...entry.source,
    checked: entry.department === "klassische-philologie" ? CHECKED : THEOLOGIES_CHECKED,
  },
});

export const LEHRAMT_LINKS: readonly Portal[] = [
  // Klassische Philologie (Latein)
  deptLink(
    "klassische-philologie",
    "studienbeginn",
    "Studienbeginn Latein",
    "Einführung, Sprachvoraussetzungen und Stundenplan",
    `${KLASSPHIL}/studium/allgemeine-informationen/`,
  ),
  deptLink(
    "klassische-philologie",
    "ordnungen",
    "Ordnungen & Modultabellen Latein",
    "Prüfungsordnungen, Modulhandbücher und Modultabellen",
    `${KLASSPHIL}/studium/studiengaenge/studienordnungen-griechisch-und-latein/`,
  ),
  deptLink(
    "klassische-philologie",
    "sprachkurse",
    "Graecum",
    "Kurse Graecum I und II, Anmeldung und Ablauf der Prüfung",
    `${KLASSPHIL}/studium/graecum/`,
  ),
  deptLink(
    "klassische-philologie",
    "beratung",
    "Mentorium Latein",
    "Hilfe bei Metrik und Prosodie, Ratgeber für Hausarbeiten",
    `${KLASSPHIL}/studium/mentorium-latein/`,
  ),
  deptLink(
    "klassische-philologie",
    "faq",
    "FAQ Latein",
    "Fragen zu Studium, Graecum und Prüfungen",
    `${KLASSPHIL}/studium/faq/`,
  ),
  deptLink(
    "klassische-philologie",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),

  // Katholische Theologie
  deptLink(
    "kaththeol",
    "studienbeginn",
    "Studienbeginn Kath. Theologie",
    "Stundenplan, Modulhandbücher und Tipps für den Anfang",
    `${KATHTHEOL}/studium/im-studium/informationen-fuer-studienanfaengerinnen/`,
  ),
  deptLink(
    "kaththeol",
    "bachelor",
    "B.Ed. Katholische Theologie",
    "Prüfungsordnung und Modulhandbuch",
    `${KATHTHEOL}/studium/im-studium/studiengaenge/bachelor-of-education-lehramt-an-gymnasien/`,
    ["teaching"],
  ),
  deptLink(
    "kaththeol",
    "master",
    "M.Ed. Katholische Theologie",
    "Prüfungsordnung und Modulhandbuch",
    `${KATHTHEOL}/studium/im-studium/studiengaenge/master-of-education-lehramt-an-gymnasien/`,
    ["teaching"],
  ),
  {
    ...deptLink(
      "kaththeol",
      "ba-studium",
      "B.A. Katholische Theologie",
      "Prüfungsordnung, Haupt- und Nebenfach",
      `${KATHTHEOL}/studium/im-studium/studiengaenge/bachelor-of-arts/`,
    ),
    programmes: ["hf-katholische-theologie", "nf-katholische-theologie"],
  },
  {
    ...deptLink(
      "kaththeol",
      "magister-studium",
      "Magister Theologiae",
      "Prüfungsordnung und Studienführer",
      `${KATHTHEOL}/studium/im-studium/studiengaenge/magister-magistra-theologiae/`,
    ),
    programmes: ["magister-theologiae"],
  },
  {
    ...deptLink(
      "kaththeol",
      "hauptpruefung-studium",
      "Theologische Hauptprüfung",
      "Ordnung des kirchlichen Abschlusses der Diözese",
      `${KATHTHEOL}/studium/im-studium/studiengaenge/magister-theologiae-theologische-hauptpruefung/`,
    ),
    programmes: ["theologische-hauptpruefung"],
  },
  deptLink(
    "kaththeol",
    "modulhandbuecher",
    "Modulhandbücher Kath. Theologie",
    "Alle Studiengänge, jeweils gültig ab dem Wintersemester",
    `${KATHTHEOL}/studium/im-studium/studiengaenge/modulhandbuecher-der-derzeit-angebotenen-studiengaenge/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "kaththeol",
    "sprachkurse",
    "Sprachkurse Kath. Theologie",
    "Bibelgriechisch, Hebräisch, Wege zum Latinum und Graecum",
    `${KATHTHEOL}/studium/im-studium/sprachkurse/`,
  ),
  deptLink(
    "kaththeol",
    "pruefungen",
    "Prüfungen Kath. Theologie",
    "Anmeldephase, Termine und Hinweise zur Abschlussprüfung",
    `${KATHTHEOL}/studium/pruefungen/`,
  ),
  deptLink(
    "kaththeol",
    "downloads",
    "Formulare Kath. Theologie",
    "Anträge, auch auf Zulassung zu Abschlussprüfungen",
    `${KATHTHEOL}/studium/formulare/`,
  ),
  deptLink(
    "kaththeol",
    "pruefungsamt",
    "Prüfungsamt Theologien",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_WISO}/theologien/`,
  ),

  // Islamische Theologie
  deptLink(
    "zith",
    "lehramt",
    "Islamische Religionslehre (Lehramt)",
    "Inhalte, Sprachvoraussetzungen und Zulassung",
    `${ZITH}/studium/studiengaenge/islamische-religionslehre-lehramt/`,
    ["teaching"],
  ),
  deptLink(
    "zith",
    "hauptfach-studium",
    "B.A. Islamische Theologie",
    "Inhalte und Einschreibung im Hauptfach",
    `${ZITH}/studium/studiengaenge/islamische-theologie-im-hauptfach-ba-teilstudiengang/`,
    ["bachelor"],
  ),
  deptLink(
    "zith",
    "nebenfach-studium",
    "Nebenfach Islamische Theologie",
    "Inhalte und Einschreibung im Nebenfach",
    `${ZITH}/studium/studiengaenge/islamische-theologie-im-nebenfach-ba-teilstudiengang/`,
    ["minor"],
  ),
  deptLink(
    "zith",
    "master",
    "M.A. Islamische Praktische Theologie",
    "Inhalte, Zulassung und Sprachkenntnisse",
    `${ZITH}/studium/studiengaenge/islamische-praktische-theologie-fuer-seelsorge-und-soziale-arbeit/`,
    ["master"],
  ),
  deptLink(
    "zith",
    "downloads",
    "Downloads Islamische Theologie",
    "Prüfungsordnungen, Modulhandbücher, Vorleistungen, Sprachnachweis",
    `${ZITH}/studium/studienangelegenheiten/downloads/`,
  ),
  deptLink(
    "zith",
    "pruefungen",
    "Modulprüfungen Islamische Theologie",
    "Anmeldung, Rücktritt, Hausarbeiten und Krankheit",
    "https://uni-tuebingen.de/de/57483",
  ),
  deptLink(
    "zith",
    "pruefungsamt",
    "Prüfungsamt Theologien",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_WISO}/theologien/`,
  ),
].map(readToday);

export const LEHRAMT_PLACES: readonly Place[] = [
  deptPlace(
    "klassische-philologie",
    "hegelbau",
    "Hegelbau",
    "Philologisches Seminar, Bibliothek im EG",
    tuebingen("Wilhelmstraße 36"),
    `${KLASSPHIL}/institut/bibliothek/`,
    slots([1, 2, 3, 4, 5], "08:00", "22:00"),
  ),
  deptPlace(
    "kaththeol",
    "theologicum",
    "Theologicum",
    "Katholisch-Theologische Fakultät, Studienfachberatung, Bibliothek",
    tuebingen("Liebermeisterstraße 12–16", "72076"),
    `${EVTHEOL}/fakultaet/bibliothek/oeffnungszeiten/`,
    [...slots([1, 2, 3, 4, 5], "08:00", "22:00"), ...slots([6], "08:30", "15:30")],
  ),
  deptPlace(
    "zith",
    "liebermeisterstrasse-18",
    "Zentrum für Islamische Theologie",
    "Seminarräume, Büros auf Ebene 5, Bibliothek auf Ebene 2",
    tuebingen("Liebermeisterstraße 18", "72076"),
    `${ZITH}/zentrum/bibliothek/`,
    slots([1, 2, 3, 4, 5], "09:00", "19:00"),
  ),
].map(readToday);

export const LEHRAMT_PORTALS: readonly Portal[] = [
  deptPortal(
    "klassische-philologie",
    "bibliothek",
    "Bibliothek Klassische Philologie",
    "Hegelbau, EG · Mo–Fr 8:00–22:00",
    `${KLASSPHIL}/institut/bibliothek/`,
  ),
  deptPortal(
    "kaththeol",
    "bibliothek",
    "Bibliothek Theologicum",
    "Liebermeisterstraße 16 · Präsenzbibliothek & Ausleihe",
    `${EVTHEOL}/fakultaet/bibliothek/`,
  ),
  deptPortal(
    "zith",
    "bibliothek",
    "Bibliothek Islamische Theologie",
    "Liebermeisterstraße 18, Ebene 2 · Mo–Fr 9:00–19:00",
    `${ZITH}/zentrum/bibliothek/`,
  ),
].map(readToday);
