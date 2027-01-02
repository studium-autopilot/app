/**
 * Study links ("Studium & Beratung") for WiSo Sozialwissenschaften:
 * Politikwissenschaft, Soziologie, Erziehungswissenschaft and EKW.
 */
import type { Portal } from "../types";
import { TUESE, WISO_SOZ, ZPA_WISO, deptLink } from "./helpers";

const IFP = `${WISO_SOZ}/politikwissenschaft`;
const IFS = `${WISO_SOZ}/soziologie`;
const IFE = `${WISO_SOZ}/erziehungswissenschaft`;
const LUI = `${WISO_SOZ}/empirische-kulturwissenschaft`;

export const WISO_SOCIAL_LINKS: readonly Portal[] = [
  // Politikwissenschaft
  deptLink(
    "politikwissenschaft",
    "studienbeginn",
    "Studienstart Politikwissenschaft",
    "Infos für Erstsemester im Bachelor",
    `${IFP}/studium/studienberatung/studienberatungs-faq/faq-ba-studiengang-politikwissenschaft/studienstart/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "politikwissenschaft",
    "faq-bachelor",
    "FAQ Bachelor Politikwissenschaft",
    "Kurse, Prüfungen, Praktikum, Auslandsstudium",
    `${IFP}/studium/studienberatung/faq-ba-studiengang-politikwissenschaft/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "politikwissenschaft",
    "downloads-bachelor",
    "B.A. Ordnungen & Modulhandbücher",
    "Downloads für Haupt- und Nebenfach",
    `${IFP}/studium/studium/bachelor/bachelorstudiengang-politikwissenschaft/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "politikwissenschaft",
    "master",
    "Masterstudiengänge IfP",
    "Übersicht, Ordnungen und Modulhandbücher",
    `${IFP}/studium/studium/master/`,
    ["master"],
  ),
  deptLink(
    "politikwissenschaft",
    "cmeps-studium",
    "M.A. CMEPS",
    "Seite des Studiengangs mit der American University in Cairo",
    "https://cmeps.eu/",
    ["master"],
  ),
  deptLink(
    "politikwissenschaft",
    "cmeps-faq",
    "FAQ CMEPS",
    "Kairo-Semester, Kosten, Visum (auf Englisch)",
    "https://cmeps.eu/faq-2/",
    ["master"],
  ),
  deptLink(
    "politikwissenschaft",
    "lehramt",
    "Lehramt Politikwissenschaft",
    "B.Ed. und M.Ed. Ordnungen und Infos",
    `${IFP}/studium/studium/lehramt-alle/`,
    ["teaching"],
  ),
  deptLink(
    "politikwissenschaft",
    "pruefungsamt",
    "Prüfungsamt Politikwissenschaft",
    "Anmeldefristen und Kontakt",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/politikwissenschaft/`,
  ),
  deptLink(
    "politikwissenschaft",
    "pruefungsamt-lehramt",
    "Prüfungsamt Lehramt (B.Ed./M.Ed.)",
    "Abschlussarbeiten, Zeugnisanträge, Fristen",
    `${ZPA_WISO}/lehramt-bachelor-of-education-master-of-education/`,
    ["teaching"],
  ),
  deptLink(
    "politikwissenschaft",
    "aktuelles",
    "Neuigkeiten am IfP",
    "Veranstaltungen, Kolloquium, Newsletter",
    `${IFP}/institut/neuigkeiten/`,
  ),

  // Soziologie
  deptLink(
    "soziologie",
    "faq",
    "FAQ zum Studium",
    "Anmeldung, Klausuren, Orientierungsprüfung, Abschlussarbeiten",
    `${IFS}/studium/faq/`,
  ),
  deptLink(
    "soziologie",
    "ordnungen",
    "Prüfungsordnungen & Modulhandbücher",
    "Bachelor und Master Soziologie",
    `${IFS}/studium/pruefungen/pruefungsordnungen/`,
  ),
  deptLink(
    "soziologie",
    "downloads",
    "Downloads Soziologie",
    "Formulare, Leitfaden, Praktikum",
    `${IFS}/studium/downloads/`,
  ),
  deptLink(
    "soziologie",
    "pruefungsamt",
    "Prüfungsamt Soziologie",
    "Zuständigkeit und Kontakt",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/soziologie/`,
  ),
  deptLink(
    "soziologie",
    "aktuelles",
    "Aktuelles am Institut",
    "Meldungen, Prüfungsfristen, Kolloquium",
    `${IFS}/institut/aktuelles/`,
  ),

  // Erziehungswissenschaft
  deptLink(
    "erziehungswissenschaft",
    "studienbeginn",
    "Studienstart (IfE)",
    "Einführungstage, Alma, Wegweiser",
    `${IFE}/studium/studienberatung-faq/studienstart/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "erziehungswissenschaft",
    "studienbeginn-lehramt",
    "Studienstart Lehramt (TüSE)",
    "Erstsemester-Infos und Orientierungswochen",
    `${TUESE}/studium/informationen-fuer-lehramtsstudierende/studienstart-erstsemester-infos/`,
    ["teaching"],
  ),
  deptLink(
    "erziehungswissenschaft",
    "beratung",
    "TüSE Studienberatung Lehramt",
    "Zentrale Beratung zum Lehramtsstudium · Wilhelmstraße 31",
    `${TUESE}/studium/studienberatung-lehramt/`,
    ["teaching"],
  ),
  deptLink(
    "erziehungswissenschaft",
    "faq",
    "FAQ Studienberatung (IfE)",
    "Prüfungen, Praktikum, Krankheit, Zeugnis",
    `${IFE}/studium/studienberatung-faq/`,
  ),
  deptLink(
    "erziehungswissenschaft",
    "ordnungen",
    "Prüfungsordnungen (IfE)",
    "Alle Ordnungen am Institut",
    `${IFE}/downloads/pruefungsordnungen/`,
  ),
  deptLink(
    "erziehungswissenschaft",
    "modulhandbuecher",
    "Modulhandbücher (IfE)",
    "Bachelor, Master und Lehramt",
    `${IFE}/downloads/modulhandbuecher/`,
  ),
  deptLink(
    "erziehungswissenschaft",
    "lehramt",
    "Bildungswissenschaften (BWS)",
    "Infos zu B.Ed. und M.Ed. Gymnasiales Lehramt",
    `${IFE}/studium/berufliches-gymnasiales-lehramt/gymnasiales-lehramt-bws/`,
    ["teaching"],
  ),
  deptLink(
    "erziehungswissenschaft",
    "ordnungen-lehramt",
    "Prüfungsordnungen Lehramt (TüSE)",
    "Rahmen- und Fachprüfungsordnungen B.Ed./M.Ed.",
    `${TUESE}/studium/informationen-fuer-lehramtsstudierende/pruefungsordnungen/`,
    ["teaching"],
  ),
  deptLink(
    "erziehungswissenschaft",
    "pruefungsamt",
    "Prüfungsamt Erziehungswissenschaft",
    "Anmeldefristen und Kontakt",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/erziehungswissenschaft/`,
  ),
  deptLink(
    "erziehungswissenschaft",
    "aktuelles",
    "Aktuelles und Termine (IfE)",
    "Meldungen und Veranstaltungen",
    `${IFE}/institut/aktuelles-und-termine/`,
  ),

  // EKW
  deptLink(
    "ekw",
    "studium",
    "Studienorganisation EKW",
    "Lehrveranstaltungen, Alma, ILIAS, Prüfungsanmeldung",
    `${LUI}/studium/studienorganisation/`,
  ),
  deptLink(
    "ekw",
    "downloads",
    "Handreichungen & Formulare A–Z",
    "Prüfungsordnungen, Modulhandbücher, Merkblätter",
    `${LUI}/studium/studienorganisation/handreichungen-tutorials-und-formulare-a-z/`,
  ),
  deptLink(
    "ekw",
    "bachelor",
    "Studienaufbau B.A. Hauptfach",
    "Module, Verlauf, Ordnungen",
    `${LUI}/studium/bachelor-hauptfach/studienaufbau-hauptfach-ekw/`,
    ["bachelor"],
  ),
  deptLink(
    "ekw",
    "minor",
    "Studienaufbau B.A. Nebenfach",
    "Module, Verlauf, Ordnungen",
    `${LUI}/studium/bachelor-nebenfach/studienaufbau-nebenfach-ekw/`,
    ["minor"],
  ),
  deptLink(
    "ekw",
    "master",
    "Studienaufbau Master EKW",
    "Profillinien, Ordnungen und Modulhandbücher",
    `${LUI}/studium/master/studienaufbau-master-ekw/`,
    ["master"],
  ),
  deptLink(
    "ekw",
    "pruefungsamt",
    "Prüfungsamt EKW",
    "Downloads und Anträge für B.A. und M.A.",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/empirische-kulturwissenschaft/`,
  ),
  deptLink("ekw", "aktuelles", "Aktuelles am LUI", "Meldungen und Veranstaltungen", `${LUI}/aktuelles/`),
];
