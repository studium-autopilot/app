/**
 * Study links ("Studium & Beratung") for Sportwissenschaft, Evangelische Theologie and Rechtswissenschaft (Jura).
 */
import type { Portal } from "../types";
import { EVTHEOL, JURA, LJPA, TUESE, WISO_SOZ, ZPA_WISO, deptLink } from "./helpers";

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

  // Jura (Nebenfach and Staatsexamen Rechtswissenschaft)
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
    ["minor"],
  ),
  deptLink(
    "jura",
    "staatsexamen-studium",
    "Aufbau des Jurastudiums",
    "Vom Grundstudium bis zur Ersten juristischen Prüfung",
    `${JURA}/studium/studieninteressierte/studiengaenge/rechtswissenschaft-abschluss-erste-juristische-pruefung/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "faq",
    "FAQ Nebenfach Rechtswissenschaft",
    "Fallbesprechungen, Grundlagenschein, Klausuren",
    `${JURA}/studium/studienfachberatung/faq/im-studium-nebenfach/`,
    ["minor"],
  ),
  deptLink(
    "jura",
    "staatsexamen-faq",
    "FAQ Erste juristische Prüfung",
    "Übungen, Zwischenprüfung, Schwerpunkt, Praktika",
    `${JURA}/studium/studienfachberatung/faq/im-studium-erste-juristische-pruefung/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "ordnungen",
    "Studien- und Prüfungsordnungen",
    "Nebenfach PO 2020, Modulhandbuch und Studienpläne",
    `${JURA}/studium/studienfachberatung/studien-und-pruefungsordnungen-und-weitere-ausbildungsvorschriften/`,
    ["minor"],
  ),
  deptLink(
    "jura",
    "staatsexamen-ordnungen",
    "Studien- und Prüfungsordnungen",
    "StudPrO, JAPrO und Studienpläne",
    `${JURA}/studium/studienfachberatung/studien-und-pruefungsordnungen-und-weitere-ausbildungsvorschriften/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "schwerpunkte-studium",
    "Schwerpunktbereiche",
    "Alle Schwerpunkte mit ihren Fächern",
    `${JURA}/studium/im-studium/schwerpunktbereiche/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "examensvorbereitung-studium",
    "Examensvorbereitung",
    "Examinatorium, Klausurenkurs, Probeexamen",
    `${JURA}/studium/im-studium/examensvorbereitung/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "universitaetspruefung-fristen",
    "Termine der Universitätsprüfung",
    "Meldefristen, Klausuren, Akteneinsicht",
    `${JURA}/einrichtungen/pruefungsamt/termine/`,
    ["stateExam"],
  ),
  deptLink(
    "jura",
    "staatspruefung-pruefungen",
    "Staatsprüfung beim Land",
    "Online-Anmeldung, Terminübersichten, Ergebnisse",
    `${LJPA}/juristenausbildung-und-pruefungen/staatspruefung-in-der-ersten-juristischen-pruefung`,
    ["stateExam"],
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
