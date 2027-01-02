/**
 * Study links ("Studium & Beratung") for Sportwissenschaft, Evangelische Theologie and Rechtswissenschaft (Jura).
 */
import type { Portal } from "../types";
import { EVTHEOL, JURA, TUESE, WISO_SOZ, ZPA_WISO, deptLink } from "./helpers";

const SPORT = `${WISO_SOZ}/sportwissenschaft`;

export const WISO_THEOL_JURA_LINKS: readonly Portal[] = [
  // Sportwissenschaft
  deptLink(
    "sportwissenschaft",
    "studienbeginn-lehramt",
    "Studienstart Lehramt (TüSE)",
    "Erstsemester-Infos und Orientierungswochen",
    `${TUESE}/studium/informationen-fuer-lehramtsstudierende/studienstart-erstsemester-infos/`,
    ["teaching"],
  ),
  deptLink(
    "sportwissenschaft",
    "lehramt",
    "Lehramt Sport (B.Ed., M.Ed.)",
    "Prüfungsordnungen, Modulhandbücher und Downloads",
    `${SPORT}/studium/studiengaenge/lehramt-bed-med/`,
    ["teaching"],
  ),
  deptLink(
    "sportwissenschaft",
    "studiengaenge",
    "B.Sc. Sportwissenschaft, alle Profile",
    "Ordnungen und Modulhandbücher 2026 und 2018",
    `${SPORT}/studium/studiengaenge/`,
    ["bachelor"],
  ),
  deptLink(
    "sportwissenschaft",
    "master",
    "M.Sc. Sportmanagement, M.Sc. Sportwissenschaft",
    "Ordnungen und Modulhandbücher 2026 und 2018",
    `${SPORT}/studium/studiengaenge/`,
    ["master"],
  ),
  deptLink(
    "sportwissenschaft",
    "pruefungen",
    "Prüfungsinformationen (IfS)",
    "Prüfungsanmeldung, Testate, Hinweise",
    `${SPORT}/studium/pruefungen/`,
  ),
  deptLink(
    "sportwissenschaft",
    "pruefungsamt",
    "Prüfungsamt Sportwissenschaft",
    "Ordnungen, Modulhandbücher, Anträge",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/sportwissenschaft/`,
  ),
  deptLink(
    "sportwissenschaft",
    "beratung",
    "Beratungsstelle am IfS",
    "Vertrauliche Unterstützung bei Problemen und Verletzungen",
    `${SPORT}/studium/beratungsstelle/`,
  ),
  deptLink(
    "sportwissenschaft",
    "abschlussarbeit",
    "Abschlussarbeiten am IfS",
    "Thema, Betreuung, Anmeldung und Abgabe",
    "https://uni-tuebingen.de/de/238203",
  ),
  deptLink(
    "sportwissenschaft",
    "unfall",
    "Sportunfall melden",
    "Unfälle in Kursen des IfS innerhalb von 3 Tagen",
    "https://uni-tuebingen.de/de/246991",
  ),
  deptLink("sportwissenschaft", "aktuelles", "Aktuelles am IfS", "Meldungen und Termine", `${SPORT}/aktuelles/`),

  // Evangelische Theologie
  deptLink(
    "evtheol",
    "studienbeginn",
    "Studienbeginn Ev. Theologie",
    "Orientierungswoche, Wegweiser, Sprachkurse",
    `${EVTHEOL}/studium/semester-und-studienplanung/studienbeginn/`,
  ),
  deptLink(
    "evtheol",
    "faq-alma",
    "FAQ Alma",
    "Anmeldung und Modulzuordnung in Alma",
    `${EVTHEOL}/studium/semester-und-studienplanung/alma/`,
  ),
  deptLink(
    "evtheol",
    "faq-dekanat",
    "FAQ für Studierende (Dekanat)",
    "Studienberatung, BAföG, Raumreservierung",
    `${EVTHEOL}/fakultaet/dekanat/faqs-und-informationen-fuer-studierende/`,
  ),
  deptLink(
    "evtheol",
    "faq-fachschaft",
    "FAQ der Fachschaft (FETT)",
    "Studienanfang, Sprachen, Gremien",
    `${EVTHEOL}/studium/fachschaft/faq/`,
  ),
  deptLink(
    "evtheol",
    "ordnungen",
    "Studien- und Prüfungsordnungen",
    "Ordnungen, Modulhandbücher und Leitfäden",
    `${EVTHEOL}/studium/studien-und-pruefungsordnungen/`,
  ),
  deptLink(
    "evtheol",
    "pruefungsamt",
    "Prüfungsamt Theologien",
    "Anmeldefristen und Kontakt",
    `${ZPA_WISO}/theologien/`,
  ),
  deptLink(
    "evtheol",
    "aktuelles",
    "Aktuelles der Fakultät",
    "Meldungen und Veranstaltungen",
    `${EVTHEOL}/fakultaet/aktuelles/`,
  ),

  // Jura (Nebenfach Rechtswissenschaft)
  deptLink(
    "jura",
    "studienbeginn",
    "Studienbeginn Jura",
    "Studienstarttage, Belegung, Klausuren im 1. Semester",
    `${JURA}/studium/studienbeginn/`,
  ),
  deptLink(
    "jura",
    "minor",
    "Aufbau Nebenfach Rechtswissenschaft",
    "Profile Zivil-, Straf- und Öffentliches Recht (PO 2020)",
    `${JURA}/studium/studieninteressierte/studiengaenge/rechtswissenschaft-als-nebenfach/aufbau-des-studiums/`,
  ),
  deptLink(
    "jura",
    "faq",
    "FAQ Nebenfach Rechtswissenschaft",
    "Fallbesprechungen, Grundlagenschein, Klausuren",
    `${JURA}/studium/studienfachberatung/faq/im-studium-nebenfach/`,
  ),
  deptLink(
    "jura",
    "ordnungen",
    "Studien- und Prüfungsordnungen",
    "Nebenfach PO 2020, Modulhandbuch und Studienpläne",
    `${JURA}/studium/studienfachberatung/studien-und-pruefungsordnungen-und-weitere-ausbildungsvorschriften/`,
  ),
  deptLink(
    "jura",
    "pruefungsamt",
    "Prüfungsamt – Infos & Formulare",
    "Attestformular, Hinweise, Anerkennung",
    `${JURA}/einrichtungen/pruefungsamt/informationen-und-formulare/`,
  ),
  deptLink(
    "jura",
    "aktuelles",
    "Aktuelles Juristische Fakultät",
    "Mitteilungen und Termine",
    `${JURA}/fakultaet/aktuelles/`,
  ),
];
