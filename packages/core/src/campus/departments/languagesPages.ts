/** Pages, buildings and libraries for the subjects of `languagesContacts.ts`. */
import type { Place, Portal } from "../types";
import {
  EVTHEOL,
  PHIL,
  ZPA_WISO,
  deptLink,
  deptPlace,
  deptPortal,
  judaistikPage,
  philZpaLinks,
  slots,
  tuebingen,
} from "./helpers";

const CHECKED = "2027-01-02";
const ROM = `${PHIL}/neuphilologie/romanisches-seminar`;
const ES = `${PHIL}/neuphilologie/englisches-seminar`;
const DS = `${PHIL}/neuphilologie/deutsches-seminar`;
const INDOLOGIE = `${PHIL}/asien-orient-wissenschaften/indologie/`;

/** A page for these programmes only, by family. */
const pageFor = (
  programmes: readonly string[],
  ...[department, suffix, name, about, url]: [string, string, string, string, string]
): Portal => ({ ...deptLink(department, suffix, name, about, url, undefined, CHECKED), programmes });

const DAZ = ["hf-deutsch-als-zweitsprache"];

export const LANGUAGES_LINKS: readonly Portal[] = [
  // Romanistik
  deptLink(
    "romanistik",
    "ba-bachelor",
    "B.A. Romanistik (PO 2022)",
    "Prüfungsordnungen, Modulhandbücher und Auslandsaufenthalt",
    `${ROM}/studium/studiengaenge/ba/ba-neu-ab-ws-2223/`,
    ["bachelor", "minor"],
    CHECKED,
  ),
  pageFor(
    ["franzoesisch", "italienisch", "spanisch"].flatMap((l) => [`hf-${l}`, `nf-${l}`]),
    "romanistik",
    "ba-alt-bachelor",
    "B.A. Romanistik (PO 2016)",
    "Für den Studienbeginn vor dem WS 2022/23",
    `${ROM}/studium/studiengaenge/ba/ba-alt-vor-ws-2223/`,
  ),
  deptLink(
    "romanistik",
    "ausland",
    "Studium im Ausland",
    "Partnerunis, Erasmus-Fristen und Stipendien",
    `${ROM}/studium/studium-im-ausland/`,
    undefined,
    CHECKED,
  ),
  deptLink(
    "romanistik",
    "anerkennung-beratung",
    "Anerkennungen Romanistik",
    "Leistungen aus dem Ausland oder einem anderen Studium",
    `${ROM}/studium/anerkennungen/`,
    undefined,
    CHECKED,
  ),
  pageFor(
    ["ma-romanische-sprachwissenschaft"],
    "romanistik",
    "sprachwissenschaft-master",
    "M.A. Romanische Sprachwissenschaft",
    "Aufbau, Prüfungsordnung und Modulhandbuch",
    `${ROM}/studium/studiengaenge/master-of-arts-ma/romanische-sprachwissenschaft/`,
  ),
  pageFor(
    ["ma-cultures-of-the-global-south"],
    "romanistik",
    "cgs-master",
    "M.A. Cultures of the Global South",
    "Profile, Auslandssemester und Doppelabschluss",
    "https://uni-tuebingen.de/forschung/zentren-und-institute/interdisciplinary-centre-for-global-south-studies/about-us/study/ma-cultures-of-the-global-south/",
  ),

  // Deutsches Seminar
  pageFor(
    DAZ,
    "germanistik",
    "daz-bachelor",
    "B.A. Deutsch als Zweitsprache",
    "Aufbau des Studiengangs und Ansprechpersonen",
    `${DS}/studiengaenge/ba-studiengaenge/ba-deutsch-als-zweitsprache/`,
  ),
  pageFor(
    DAZ,
    "germanistik",
    "daz-praktikum-studium",
    "Praktikum Deutsch als Zweitsprache",
    "Einmal in der Woche, etwa ein Schuljahr lang",
    `${DS}/studiengaenge/ba-studiengaenge/ba-deutsch-als-zweitsprache/das-praktikum/`,
  ),
  pageFor(
    ["ma-interkulturelle-deutsch-franzoesische-studien"],
    "germanistik",
    "eifa-master",
    "M.A. Interkulturelle Studien (EIFA)",
    "Studienverlauf in Aix-en-Provence und Tübingen",
    `${DS}/abteilungen/neuere-deutsche-literatur/mitarbeitende/prof-dr-dorothee-kimmich/international/ma-interkulturelle-deutsch-franzoesische-studien-eifa/studiengang/`,
  ),

  // Englisches Seminar
  pageFor(
    ["nf-skandinavistik-mediaevistik"],
    "anglistik",
    "skandinavistik-minor",
    "Nebenfach Skandinavistik",
    "Modulhandbuch, Prüfungsordnung und Studienverlauf",
    `${ES}/sections/skandinavistik/studium/`,
  ),
  pageFor(
    ["nf-african-literary-and-cultural-studies"],
    "anglistik",
    "african-studies-minor",
    "African Literary and Cultural Studies",
    "Aufbau und Kurse des laufenden Semesters",
    `${ES}/study/bachelor-programmes/ba-african-literary-and-cultural-studies/`,
  ),

  // Indologie
  deptLink(
    "indologie",
    "studium",
    "Studium Indologie",
    "Voraussetzungen, Sprachen und Studiengänge",
    `${INDOLOGIE}studium/`,
    undefined,
    CHECKED,
  ),
  ...philZpaLinks("indologie"),
  deptLink(
    "indologie",
    "aktuelles",
    "Abteilung für Indologie",
    "Aktuelles und Vorträge",
    INDOLOGIE,
    undefined,
    CHECKED,
  ),

  // Judaistik
  deptLink(
    "judaistik",
    "studium",
    "Studium Judaistik",
    "Prüfungsordnungen und Modulhandbücher",
    judaistikPage("studium/"),
    undefined,
    CHECKED,
  ),
  deptLink(
    "judaistik",
    "pruefungsamt",
    "Prüfungsamt Theologien",
    "Anmeldefristen und Kontakt",
    `${ZPA_WISO}/theologien/`,
    undefined,
    CHECKED,
  ),
];

export const LANGUAGES_PLACES: readonly Place[] = [
  deptPlace(
    "indologie",
    "nauklerstrasse-35",
    "Nauklerstraße 35",
    "Abteilung für Indologie, 3. OG",
    tuebingen("Nauklerstraße 35"),
    INDOLOGIE,
  ),
  deptPlace(
    "judaistik",
    "theologicum",
    "Theologicum",
    "Seminar für Religionswissenschaft und Judaistik, Bibliothek",
    tuebingen("Liebermeisterstraße 12–16", "72076"),
    `${EVTHEOL}/fakultaet/bibliothek/oeffnungszeiten/`,
    [...slots([1, 2, 3, 4, 5], "08:00", "22:00"), ...slots([6], "08:30", "15:30")],
  ),
];

export const LANGUAGES_PORTALS: readonly Portal[] = [
  deptPortal(
    "indologie",
    "bibliothek",
    "Bibliothek Indologie",
    "Brechtbau-Bibliothek, Wilhelmstraße 50, 2. OG und Raum U02",
    `${INDOLOGIE}bibliothek/`,
  ),
  deptPortal(
    "judaistik",
    "bibliothek",
    "Bibliothek Theologicum",
    "Liebermeisterstraße 16 · Präsenzbibliothek & Ausleihe",
    `${EVTHEOL}/fakultaet/bibliothek/`,
  ),
];
