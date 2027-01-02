/**
 * Study links ("Studium & Beratung") for Philosophische Fakultät (part 2):
 * Romanistik, Medienwissenschaft, Sprachwissenschaft, Ethnologie, Koreanistik, Kunstgeschichte, UFG, Neuphilologie.
 */
import type { Portal } from "../types";
import { PHIL, ZPA_PHIL, deptLink, philZpaLinks } from "./helpers";

const ROM = `${PHIL}/neuphilologie/romanisches-seminar`;
const MEWI = `${PHIL}/philosophie-rhetorik-medien/institut-fuer-medienwissenschaft`;
const SFS = `${PHIL}/neuphilologie/seminar-fuer-sprachwissenschaft`;
const ETHNO = `${PHIL}/asien-orient-wissenschaften/ethnologie`;
const KOR = `${PHIL}/asien-orient-wissenschaften/koreanistik`;
const KHI = `${PHIL}/altertums-und-kunstwissenschaften/kunsthistorisches-institut`;
const UFG = `${PHIL}/altertums-und-kunstwissenschaften/ur-und-fruehgeschichte-und-archaeologie-des-mittelalters`;
const DS = `${PHIL}/neuphilologie/deutsches-seminar`;

export const PHIL_LINKS_B: readonly Portal[] = [
  // Romanistik
  deptLink(
    "romanistik",
    "studienbeginn",
    "Studienbeginn Romanistik",
    "Infoveranstaltung, Einstufungstest und Propädeutikum",
    `${ROM}/studium/studienbeginn/`,
  ),
  deptLink(
    "romanistik",
    "pruefungen",
    "Kurs- und Prüfungsanmeldungen",
    "Regeln zu ALMA-Kursbelegung und Prüfungsanmeldung",
    `${ROM}/studium/anmeldungen/`,
  ),
  deptLink(
    "romanistik",
    "downloads-bachelor",
    "B.Ed. Romanistik (PO 2022)",
    "Prüfungsordnungen, Modulhandbücher und Auslandsaufenthalt",
    `${ROM}/studium/studiengaenge/bed/bed-neu-ab-ws-2223/`,
    ["teaching"],
  ),
  deptLink(
    "romanistik",
    "downloads-master",
    "M.Ed. Romanistik",
    "Prüfungsordnungen, Modulhandbücher und Masterarbeit",
    `${ROM}/studium/studiengaenge/med/`,
    ["teaching"],
  ),
  deptLink(
    "romanistik",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink(
    "romanistik",
    "aktuelles",
    "Romanisches Seminar",
    "Aktuelles und Informationen des Seminars",
    `${ROM}/home/`,
  ),

  // Medienwissenschaft
  deptLink(
    "medienwissenschaft",
    "bachelor",
    "B.A. Medienwissenschaft",
    "Studienaufbau, Module und Infos für Erstsemester",
    `${MEWI}/studium/studiengaenge/ba-medienwissenschaft-ab-2026/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "medienwissenschaft",
    "faq-bachelor",
    "FAQ B.A. Medienwissenschaft",
    "Häufige Fragen vor Bewerbung und im Studium",
    `${MEWI}/studium/studiengaenge/ba-medienwissenschaft-ab-2026/faq-informationen-zum-studium/vor-der-bewerbung/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "medienwissenschaft",
    "faq-abschluss",
    "FAQ B.A.-Arbeit & Abschluss",
    "Anmeldung, Umfang, Bearbeitungszeit und Abgabe",
    `${MEWI}/studium/studiengaenge/ba-medienwissenschaft-ab-2019/faq-informationen-zum-studium/ba-arbeit-und-studienabschluss/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "medienwissenschaft",
    "downloads",
    "Studienunterlagen & Downloads",
    "Prüfungsordnungen, Modulhandbücher und Leitfäden",
    `${MEWI}/studium/studienunterlagen/`,
  ),
  deptLink(
    "medienwissenschaft",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink(
    "medienwissenschaft",
    "aktuelles",
    "Aktuelles Medienwissenschaft",
    "Neuigkeiten und Termine des Instituts",
    `${MEWI}/aktuelles/`,
  ),

  // Sprachwissenschaft
  deptLink(
    "sprachwissenschaft",
    "studiengaenge",
    "Studiengänge am SfS",
    "Übersicht zu Computerlinguistik (ISCL) und Allg. Sprachwissenschaft",
    `${SFS}/studium-lehre/studiengaenge/`,
  ),
  deptLink(
    "sprachwissenschaft",
    "studium",
    "Computerlinguistik (ISCL)",
    "B.A., Nebenfach und M.A. Computerlinguistik",
    `${SFS}/studium-lehre/studiengaenge/computerlinguistik/`,
  ),
  deptLink(
    "sprachwissenschaft",
    "downloads",
    "Allgemeine Sprachwissenschaft",
    "B.A., Nebenfach, M.A. und Modulhandbücher",
    `${SFS}/studium-lehre/studiengaenge/allgemeine-sprachwissenschaft/`,
  ),
  deptLink(
    "sprachwissenschaft",
    "faq",
    "FAQ Sprachwissenschaft & ISCL",
    "ECTS, Studienaufbau, Praktika und Prüfungen",
    `${SFS}/studium-lehre/studiengaenge/faq/`,
  ),
  ...philZpaLinks("sprachwissenschaft"),
  deptLink(
    "sprachwissenschaft",
    "fachschaft",
    "Fachschafts-Portal & Infos",
    "Guides, Alma-Hilfe, Veranstaltungen und Neuigkeiten",
    "https://fs-linguistics.github.io/",
  ),

  // Ethnologie
  deptLink(
    "ethnologie",
    "studienbeginn",
    "Studienbeginn Ethnologie",
    "Einstiegshilfen zur Studienplanung und zum wiss. Arbeiten",
    `${ETHNO}/studium/ueber-das-studium/studienbeginn/`,
  ),
  deptLink(
    "ethnologie",
    "faq",
    "FAQ Ethnologie",
    "Prüfungsordnungen, Orientierungs-/Zwischenprüfung, Sprechstunden",
    `${ETHNO}/studium/faq/`,
  ),
  deptLink(
    "ethnologie",
    "downloads",
    "Downloads Ethnologie",
    "Formulare, Leitfäden, Auslandsstudium und Bibliotheksordnungen",
    `${ETHNO}/downloads/`,
  ),
  ...philZpaLinks("ethnologie"),
  deptLink(
    "ethnologie",
    "aktuelles",
    "Aktuelles Ethnologie",
    "Veranstaltungen, Hinweise und Meldungen der Abteilung",
    `${ETHNO}/aktuelles/`,
  ),

  // Koreanistik
  deptLink(
    "koreanistik",
    "faq",
    "FAQ Koreanistik",
    "Sprachkurse, Einstufung und obligatorisches Auslandsjahr",
    `${KOR}/studium/informationen-zum-studium/haeufig-gestellte-fragen/`,
  ),
  deptLink(
    "koreanistik",
    "beratung",
    "Studienberatung Koreanistik",
    "Beratung für B.A., M.A., Sprachkurse und Mentoring",
    `${KOR}/studium/informationen-zum-studium/studienberatung/`,
  ),
  deptLink(
    "koreanistik",
    "downloads",
    "Hilfsmittel & Downloads",
    "Formulare, Leitfäden und Downloads für das Studium",
    `${KOR}/studium/hilfsmitteldownloads/`,
  ),
  deptLink(
    "koreanistik",
    "ausland",
    "Auslandsstudium & TUCKU",
    "Informationen zum obligatorischen Auslandsjahr in Seoul",
    `${KOR}/tucku/`,
  ),
  ...philZpaLinks("koreanistik"),
  deptLink(
    "koreanistik",
    "aktuelles",
    "Abteilung für Koreanistik",
    "Aktuelles, Termine und Überblick",
    `${KOR}/abteilung/`,
  ),

  // Kunstgeschichte
  deptLink(
    "kunstgeschichte",
    "studium",
    "Studium Kunstgeschichte",
    "Studienaufbau, Praktika und Beratungsangebote",
    `${KHI}/studium/`,
  ),
  deptLink(
    "kunstgeschichte",
    "studiengaenge",
    "Studiengänge & Fristen",
    "B.A., M.A., Orientierungs- und Zwischenprüfung",
    `${KHI}/studium/studiengaenge/`,
  ),
  deptLink(
    "kunstgeschichte",
    "downloads",
    "Formulare & Leitfäden (KHI)",
    "Scheine, Antiplagiatserklärung, Exkursionsnachweise und Leitfaden",
    `${KHI}/studium/nuetzliche-informationen/formulare/`,
  ),
  ...philZpaLinks("kunstgeschichte"),
  deptLink(
    "kunstgeschichte",
    "aktuelles",
    "Kunsthistorisches Institut",
    "Termine, Vorträge und Prüfungsanmeldezeiträume",
    `${KHI}/institut/`,
  ),

  // Ur- und Frühgeschichte (UFG)
  deptLink(
    "ufg",
    "studium",
    "Studium UFG",
    "Überblick über Bachelor- und Masterstudiengänge sowie Flyer",
    `${UFG}/studium/`,
  ),
  deptLink(
    "ufg",
    "bachelor",
    "B.A. Ur- und Frühgeschichte",
    "Studienaufbau, Haupt- und Nebenfach, Fachnote",
    `${UFG}/studium/bachelor/`,
    ["bachelor", "minor"],
  ),
  ...philZpaLinks("ufg"),
  deptLink("ufg", "aktuelles", "Aktuelles UFG", "Hinweise und Meldungen des Instituts", `${UFG}/aktuelles/`),

  // Neuphilologie (M.A. Literatur- und Kulturtheorie)
  deptLink(
    "neuphilologie",
    "master",
    "M.A. Literatur- und Kulturtheorie",
    "Informationen zum Theoriemaster und Education plus+",
    `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/`,
    ["master"],
  ),
  deptLink(
    "neuphilologie",
    "downloads-master",
    "Downloads M.A. Literatur- und Kulturtheorie",
    "Modulhandbuch, Ordnungen, Portfolio- und Projektmodul-Infos",
    `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/downloads-zum-master-literatur-und-kulturtheorie/`,
    ["master"],
  ),
  ...philZpaLinks("neuphilologie"),
  deptLink(
    "neuphilologie",
    "aktuelles",
    "Fachbereich Neuphilologie",
    "Aktuelles und Überblick des Fachbereichs",
    `${PHIL}/neuphilologie/`,
  ),
];
