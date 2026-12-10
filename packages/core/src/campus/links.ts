/**
 * "Studium & Beratung" of `Kontakte & Orte`: the Fachbereich's pages a student reads at the start and while organising the
 * studies (first steps, FAQ, module handbooks and plans, changes to the courses), and the university's advice pages beyond the
 * offices. Pages that exist per degree carry `for`; each was opened on the day in `source.checked`.
 */
import type { Portal } from "./types";

const CHECKED = "2026-11-12";
const WIWI = "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft";
const SERVICE = `${WIWI}/studium/service-beratung`;

const page = (id: string, name: string, about: string, url: string, only?: Portal["for"]): Portal => ({
  id,
  name,
  about,
  url,
  ...(only ? { for: only } : {}),
  source: { url, checked: CHECKED },
});

export const STUDY_LINKS: readonly Portal[] = [
  page("studienbeginn-bachelor", "Studienbeginn", "Infos für Erstsemester im Bachelor", `${SERVICE}/studienbeginn/studienbeginn-bachelorstudiengaenge/`, ["bachelor", "minor"]),
  page("studienbeginn-master", "Studienbeginn", "Infos für Erstsemester im Master", `${SERVICE}/studienbeginn/studienbeginn-masterstudiengaenge/`, ["master"]),
  page("studienbeginn", "Studienbeginn", "Infos für Erstsemester", `${SERVICE}/studienbeginn/`, ["teaching"]),
  page("faq-bachelor", "FAQ Bachelor", "Anmeldung, Tutorien, Klausuren, Orientierungsprüfung", `${SERVICE}/studienfachberatung/faqs-bachelor/`, ["bachelor", "minor", "teaching"]),
  page("faq-master", "FAQ Master", "Anmeldung, Klausuren, Hilfsmittel, Ergebnisse", `${SERVICE}/studienfachberatung/faqs-master/`, ["master", "teaching"]),
  page("downloads-bachelor", "Modulhandbuch und Pläne", "Downloads für den Bachelor", `${SERVICE}/downloads-links-studienplaene/downloads-bachelor/`, ["bachelor", "minor", "teaching"]),
  page("downloads-master", "Modulhandbuch und Pläne", "Downloads für den Master", `${SERVICE}/downloads-links-studienplaene/downloads-master/`, ["master", "teaching"]),
  page(
    "pruefungsamt-fachbereich",
    "Prüfungsamt WiWi",
    "Fristen, Prüfungstermine, Downloads",
    "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/",
  ),
  page("aktuelles", "Aktuelles zum Studium", "Änderungen am Lehrangebot", `${SERVICE}/studienorganisation/aktuelles-zum-studium/`),
  page(
    "beeintraechtigung",
    "Studieren mit Beeinträchtigung",
    "Beratung, Nachteilsausgleich · Wilhelmstraße 19, Raum 3.25",
    "https://uni-tuebingen.de/studium/beratung-und-info/studieren-mit-beeintraechtigung/",
  ),
  page(
    "veranstaltungen",
    "Veranstaltungen für Studierende",
    "Karrieremessen, Mentoring, mit Anmeldefristen",
    `${WIWI}/praxis-und-alumni/studierende/veranstaltungen/`,
  ),
  page(
    "career-service",
    "Career Service",
    "Praktikum, Berufseinstieg",
    "https://uni-tuebingen.de/einrichtungen/verwaltung/iii-studium-und-lehre/ueberfachliche-bildung-und-berufliche-orientierung/career-service/",
  ),
];
