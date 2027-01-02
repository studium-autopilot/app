/**
 * Study links, places and libraries for Japanologie, Sinologie and the Slavisches Seminar.
 */
import type { Place, Portal, Source } from "../types";
import {
  PHIL,
  brechtbauPlace,
  brechtbauPortal,
  deptLink,
  deptPlace,
  deptPortal,
  philZpaLinks,
  slots,
  tuebingen,
} from "./helpers";

const CHECKED = "2027-01-02";
const JAP = `${PHIL}/asien-orient-wissenschaften/japanologie`;
const SINO = `${PHIL}/asien-orient-wissenschaften/sinologie`;
const SLAV = `${PHIL}/neuphilologie/slavisches-seminar`;
const PGO = `${SINO}/studium/studiengaenge/ma-politik-und-gesellschaft-ostasiens`;

/** The helpers carry the date of the first check of the faculty's pages; these were read later. */
const read = <T extends { source: Source }>(entries: readonly T[]): readonly T[] =>
  entries.map((entry) => ({ ...entry, source: { ...entry.source, checked: CHECKED } }));

const only = (programmes: readonly string[], link: Portal): Portal => ({ ...link, programmes });

export const PHIL_ASIA_SLAVIC_LINKS: readonly Portal[] = read([
  // Japanologie
  deptLink(
    "japanologie",
    "studium",
    "Studium Japanologie",
    "Aktuelles und Termine, Einführung und Einstufungstest",
    `${JAP}/studium/`,
  ),
  deptLink(
    "japanologie",
    "faq",
    "FAQ Japanologie",
    "Japanisch-Vorkenntnisse, Anwesenheit, Kosten des Kyōto-Aufenthalts",
    `${JAP}/studium/haeufige-fragen/`,
  ),
  deptLink(
    "japanologie",
    "bachelor",
    "B.A. Japanologie",
    "Studienaufbau in Haupt- und Nebenfach",
    `${JAP}/studium/bachelor/`,
    ["bachelor", "minor"],
  ),
  deptLink("japanologie", "master", "M.A. Japanologie", "Studienaufbau und Bewerbung", `${JAP}/studium/master/`, [
    "master",
  ]),
  only(
    ["hf-japanologie"],
    deptLink(
      "japanologie",
      "kyoto-anmeldung",
      "Anmeldung Kyōto-Aufenthalt",
      "Anmeldung und FAQ zum Auslandsjahr, mit ZDV-Login",
      `${JAP}/kyoto-zentrum/kyooto-anmeldung/`,
    ),
  ),
  only(
    ["hf-japanologie"],
    deptLink(
      "japanologie",
      "kyoto-termine",
      "Semestertermine Kyōto",
      "Beginn, Ende und freie Tage am Tübinger Zentrum für Japanstudien",
      `${JAP}/kyoto-zentrum/semestertermine/`,
    ),
  ),
  deptLink(
    "japanologie",
    "ausland",
    "Austausch mit Japan",
    "Partneruniversitäten; Registrierung bis 20. Oktober, Bewerbung bis 25. November",
    `${JAP}/studium/auslandsstudium/`,
  ),
  ...philZpaLinks("japanologie"),

  // Sinologie
  only(
    ["hf-sinologie", "hf-sinologie-berufspraktisch", "nf-sinologie", "bed-chinesisch"],
    deptLink(
      "sinologie",
      "studienbeginn",
      "Studienbeginn Sinologie",
      "Erste Schritte, Vorkenntnisse und Nebenfächer",
      `${SINO}/studium/studienbeginn/`,
    ),
  ),
  deptLink(
    "sinologie",
    "lehramt",
    "Lehramt Chinesisch",
    "Aufbau von B.Ed. und M.Ed. Chinesisch",
    `${SINO}/studium/studiengaenge/bed-med-chinesisch-lehramt/`,
    ["teaching"],
  ),
  only(
    ["ma-politik-und-gesellschaft-ostasiens"],
    deptLink(
      "sinologie",
      "pgo",
      "M.A. Politik und Gesellschaft Ostasiens",
      "Studienaufbau, Lehrveranstaltungen und Aktuelles",
      `${PGO}/`,
    ),
  ),
  only(
    ["ma-politik-und-gesellschaft-ostasiens"],
    deptLink(
      "sinologie",
      "pgo-ausland",
      "Studieren in Ostasien",
      "Auslandssemester im PGO und ihre Anerkennung",
      `${PGO}/studieren-in-ostasien/`,
    ),
  ),
  only(
    ["hf-sinologie", "hf-sinologie-berufspraktisch", "bed-chinesisch"],
    deptLink(
      "sinologie",
      "peking",
      "Auslandssemester in Peking",
      "ECLC an der Peking University: Ablauf, Kosten und Zeitplan",
      `${SINO}/abteilung-fuer-sinologie/eclc/`,
    ),
  ),
  deptLink(
    "sinologie",
    "ausland",
    "Auslandsstudium Sinologie",
    "Partneruniversitäten, Bewerbung bis 1. Dezember, und Sommerkurs in Taiwan",
    `${SINO}/studium/auslandsstudium/`,
  ),
  deptLink(
    "sinologie",
    "downloads",
    "Formulare & Merkblätter",
    "Scheine, Zitierweise und Hinweise zur Abschlussarbeit",
    `${SINO}/studium/lehrveranstaltungen/formulare-merkblaetter/`,
  ),
  deptLink("sinologie", "aktuelles", "Abteilung für Sinologie", "Aktuelles und Veranstaltungen", `${SINO}/aktuelles/`),
  ...philZpaLinks("sinologie"),

  // Slavisches Seminar
  deptLink(
    "slavistik",
    "studienbeginn",
    "Studienbeginn Slavistik",
    "Sprachwahl, Einstufungstest und erstes Semester, auch im Lehramt",
    `${SLAV}/institut/zielgruppen/studienanfaenger/`,
    ["bachelor", "minor", "teaching"],
  ),
  deptLink("slavistik", "faq", "FAQ Slavistik", "Häufige Fragen zum Studium", `${SLAV}/studium/faq/`),
  deptLink(
    "slavistik",
    "lehramt",
    "B.Ed. Russisch",
    "Aufbau des Lehramtsstudiums",
    `${SLAV}/studium/bachelor-of-education-russisch/`,
    ["teaching"],
  ),
  deptLink(
    "slavistik",
    "hausarbeiten",
    "Regeln für Hausarbeiten",
    "Abgabe bis 30. April oder 31. Oktober, Form und Umfang",
    `${SLAV}/studium/regelungen-fuer-hausarbeiten-und-sonstige-schriftliche-arbeiten/`,
  ),
  deptLink(
    "slavistik",
    "ausland",
    "Auslandsstudium Slavistik",
    "Erasmus: Bewerbung bis 1. April oder 1. Oktober",
    `${SLAV}/international/`,
  ),
  deptLink(
    "slavistik",
    "warschau",
    "Deutsch-polnische Studien",
    "Profilbereich C im M.A. mit dem dritten Semester in Warschau",
    `${SLAV}/studium/ma-slavistik/deutsch-polnische-transkulturelle-studien/`,
    ["master"],
  ),
  ...philZpaLinks("slavistik"),
  deptLink("slavistik", "aktuelles", "Slavisches Seminar", "Aktuelles und Überblick", `${SLAV}/`),
]);

export const PHIL_ASIA_SLAVIC_PLACES: readonly Place[] = read([
  deptPlace(
    "japanologie",
    "wilhelmstrasse-90",
    "Wilhelmstraße 90",
    "Japanologie, Übungsräume und Fachbibliothek",
    tuebingen("Wilhelmstraße 90"),
    `${JAP}/bibliothek/oeffnungszeiten/`,
    [...slots([1, 3, 4], "11:00", "16:00"), ...slots([2], "11:00", "13:30")],
  ),
  deptPlace(
    "sinologie",
    "wilhelmstrasse-133",
    "Wilhelmstraße 133",
    "Abteilung für Sinologie, Sekretariat und Bibliothek",
    tuebingen("Wilhelmstraße 133"),
    `${SINO}/abteilung-fuer-sinologie/bibliothek/`,
    slots([1, 2, 3, 4, 5], "10:00", "16:00"),
  ),
  brechtbauPlace("slavistik", "Slavisches Seminar, Sekretariat R. 528, Brechtbau-Bibliothek (1./2. OG)"),
]);

export const PHIL_ASIA_SLAVIC_PORTALS: readonly Portal[] = read([
  deptPortal(
    "japanologie",
    "bibliothek",
    "Fachbibliothek Japanologie",
    "Wilhelmstraße 90 · eigene Zeiten in der vorlesungsfreien Zeit",
    `${JAP}/bibliothek/oeffnungszeiten/`,
  ),
  deptPortal(
    "sinologie",
    "bibliothek",
    "Bibliothek der Sinologie",
    "Wilhelmstraße 133",
    `${SINO}/abteilung-fuer-sinologie/bibliothek/`,
  ),
  brechtbauPortal("slavistik"),
]);
