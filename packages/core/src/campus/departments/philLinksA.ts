/**
 * Study links ("Studium & Beratung") for Philosophische Fakultät (part 1):
 * Germanistik, Anglistik, Philosophie, Romanistik, Geschichte, Rhetorik, Medienwissenschaft.
 */
import type { Portal } from "../types";
import { PHIL, ZPA_PHIL, deptLink, philZpaLinks } from "./helpers";

const DS = `${PHIL}/neuphilologie/deutsches-seminar`;
const ES = `${PHIL}/neuphilologie/englisches-seminar`;
const PHILO = `${PHIL}/philosophie-rhetorik-medien/philosophisches-seminar`;
const ROM = `${PHIL}/neuphilologie/romanisches-seminar`;
const HIST = `${PHIL}/geschichtswissenschaft`;
const RHET = `${PHIL}/philosophie-rhetorik-medien/seminar-fuer-allgemeine-rhetorik`;
const MEWI = `${PHIL}/philosophie-rhetorik-medien/institut-fuer-medienwissenschaft`;

export const PHIL_LINKS_A: readonly Portal[] = [
  // Germanistik
  deptLink(
    "germanistik",
    "studienbeginn",
    "Vor dem Studium (Deutsches Seminar)",
    "Überblick für Studienanfänger und Studiengänge",
    `${DS}/vor-dem-studium/`,
  ),
  deptLink(
    "germanistik",
    "studium",
    "Während des Studiums",
    "Beratung, Fachschaften, Verwaltung und Auslandsaufenthalte",
    `${DS}/waehrend-des-studiums/`,
  ),
  deptLink(
    "germanistik",
    "downloads-bachelor",
    "Downloads B.A. Germanistik",
    "Modulhandbücher, Prüfungsordnungen und Formulare",
    `${DS}/studiengaenge/ba-studiengaenge/downloads/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "germanistik",
    "lehramt",
    "Lehramt Deutsch (B.Ed./M.Ed.)",
    "Studienaufbau, Prüfungsordnungen und Modulhandbücher",
    `${DS}/studiengaenge/lehramt-deutschbedmed/`,
    ["teaching"],
  ),
  deptLink(
    "germanistik",
    "downloads-master",
    "Downloads M.A. Deutsches Seminar",
    "Modulhandbücher und Formulare für Masterstudiengänge",
    `${DS}/studiengaenge/ma-studiengaenge/downloads/`,
    ["master"],
  ),
  deptLink(
    "germanistik",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Prüfungsordnungen, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink("germanistik", "aktuelles", "Deutsches Seminar", "Meldungen und Termine des Seminars", `${DS}/`),

  // Anglistik
  deptLink(
    "anglistik",
    "studienbeginn",
    "Future Students (Englisches Seminar)",
    "Einstieg und Informationen zu den Studiengängen",
    `${ES}/study/future-students/`,
  ),
  deptLink(
    "anglistik",
    "beratung",
    "Help & Advice",
    "Studienberatung, Helpdesk und Ansprechpersonen",
    `${ES}/study/help-and-advice/`,
  ),
  deptLink(
    "anglistik",
    "faq",
    "FAQ Englisches Seminar",
    "Kursanmeldung, Prüfungen, Haus- und Abschlussarbeiten",
    `${ES}/study/help-and-advice/frequently-asked-questions/`,
  ),
  deptLink(
    "anglistik",
    "fristen",
    "Dates and Deadlines",
    "Aktuelle Belegungs-, Abmelde- und Prüfungsfristen",
    `${ES}/study/help-and-advice/dates-and-deadlines/`,
  ),
  ...philZpaLinks("anglistik"),
  deptLink("anglistik", "aktuelles", "Englisches Seminar", "Aktuelles, Termine und News", `${ES}/`),

  // Philosophie
  deptLink(
    "philosophie",
    "studium",
    "Studium Philosophie",
    "Übersicht zu Studiengängen, Beratung und Fachschaft",
    `${PHILO}/studium/`,
  ),
  deptLink(
    "philosophie",
    "ordnungen",
    "Prüfungsordnungen & Modulhandbücher",
    "Ordnungen, Eigenständigkeitserklärung und Modulhandbücher",
    `${PHILO}/studium/lehrveranstaltungen-pruefungsordnungen-eigenstaendigkeitserklaerung-und-modulhandbuecher/`,
  ),
  deptLink(
    "philosophie",
    "lehramt",
    "Lehramt Philosophie/Ethik",
    "Informationen zu B.Ed. und M.Ed. Philosophie/Ethik",
    `${PHILO}/studium/lehramt-in-tuebingen/`,
    ["teaching"],
  ),
  deptLink(
    "philosophie",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink(
    "philosophie",
    "aktuelles",
    "Philosophisches Seminar",
    "Aktuelles, Termine und Kontakt in der Alten Burse",
    `${PHILO}/seminar/`,
  ),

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

  // Geschichte
  deptLink(
    "geschichte",
    "studium",
    "Studium Geschichtswissenschaft",
    "Einstieg, Beratung, BAföG und Fachschaft",
    `${HIST}/studium/`,
  ),
  deptLink(
    "geschichte",
    "faq",
    "FAQ Geschichtswissenschaft",
    "Module, Orientierungsprüfung, Latein und Abschlussarbeiten",
    `${HIST}/studium/beratung-und-hilfe/faqs-haeufig-gestellte-fragen/`,
  ),
  deptLink(
    "geschichte",
    "ordnungen",
    "Studienangebot & Ordnungen",
    "Studiengänge, Prüfungsordnungen und Modulhandbücher",
    `${HIST}/studium/studienangebot/`,
  ),
  deptLink(
    "geschichte",
    "pruefungen",
    "Prüfungsangelegenheiten Geschichte",
    "Klausurtermine, Lateinklausur und Eigenständigkeitserklärung",
    `${HIST}/studium/pruefungsangelegenheiten/`,
  ),
  deptLink(
    "geschichte",
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
  deptLink(
    "geschichte",
    "aktuelles",
    "Aktuelles Geschichtswissenschaft",
    "Meldungen und Öffnungszeiten des Hegelbaus",
    `${HIST}/fachbereich/aktuelles/`,
  ),

  // Rhetorik
  deptLink(
    "rhetorik",
    "studienbeginn",
    "Rund ums Studium (Bachelor)",
    "Orientierungswoche, Studienaufbau und Auslandsstudium",
    `${RHET}/studium/bachelor/rund-ums-studium/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "rhetorik",
    "faq-bachelor",
    "FAQ zum Bachelor Rhetorik",
    "ALMA, Prüfungen, Krankheit/Attest und Studienaufbau",
    `${RHET}/studium/bachelor/faq-zum-bachelor/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "rhetorik",
    "faq-master",
    "FAQ zum Master Rhetorik",
    "Häufige Fragen zum Masterstudium Allgemeine Rhetorik",
    `${RHET}/studium/master/faq-zum-master/`,
    ["master"],
  ),
  deptLink(
    "rhetorik",
    "studium",
    "Studium & Vorlesungsverzeichnis",
    "Überblick über Bachelor, Master und Veranstaltungen",
    `${RHET}/studium/`,
  ),
  ...philZpaLinks("rhetorik"),
  deptLink(
    "rhetorik",
    "aktuelles",
    "Seminar für Allgemeine Rhetorik",
    "Neuigkeiten, Veranstaltungen und Kolloquien",
    `${RHET}/institut/`,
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
];
