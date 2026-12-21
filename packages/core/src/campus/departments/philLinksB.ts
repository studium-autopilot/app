/**
 * Study links ("Studium & Beratung") for Philosophische Fakultät (part 2):
 * Sprachwissenschaft, Ethnologie, Koreanistik, Kunstgeschichte, UFG, Neuphilologie.
 */
import type { Portal } from "../types";
import { PHIL, ZPA_PHIL, deptLink, philZpaLinks } from "./helpers";

const SFS = `${PHIL}/neuphilologie/seminar-fuer-sprachwissenschaft`;
const ETHNO = `${PHIL}/asien-orient-wissenschaften/ethnologie`;
const KOR = `${PHIL}/asien-orient-wissenschaften/koreanistik`;
const KHI = `${PHIL}/altertums-und-kunstwissenschaften/kunsthistorisches-institut`;
const UFG = `${PHIL}/altertums-und-kunstwissenschaften/ur-und-fruehgeschichte-und-archaeologie-des-mittelalters`;
const DS = `${PHIL}/neuphilologie/deutsches-seminar`;

export const PHIL_LINKS_B: readonly Portal[] = [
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

  // Neuphilologie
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
  deptLink(
    "neuphilologie",
    "studium",
    "Studium Internationale Literaturen",
    "Beratung, Portfolio, Importmodul und Auslandsaufenthalt",
    `${DS}/abteilungen/internationale-literaturen/studium/`,
  ),
  deptLink(
    "neuphilologie",
    "downloads-bachelor",
    "Downloads B.A. (Deutsches Seminar)",
    "Modulhandbücher, Prüfungsordnungen und Formulare",
    `${DS}/studiengaenge/ba-studiengaenge/downloads/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "neuphilologie",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink(
    "neuphilologie",
    "aktuelles",
    "Fachbereich Neuphilologie",
    "Aktuelles und Überblick des Fachbereichs",
    `${PHIL}/neuphilologie/`,
  ),
];
