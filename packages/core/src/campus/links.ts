/**
 * "Studium & Beratung" of `Kontakte & Orte`: the Fachbereich's pages a student reads at the start and while organising the
 * studies (first steps, FAQ, module handbooks and plans, changes to the courses), and the university's advice pages beyond the
 * offices. Pages that exist per degree carry `for`; each was opened on the day in `source.checked`.
 */
import { DEPARTMENT_LINKS } from "./departments";
import type { Portal } from "./types";

const CHECKED = "2026-11-12";
const WIWI =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft";
const SERVICE = `${WIWI}/studium/service-beratung`;

const page = (id: string, name: string, about: string, url: string, only?: Portal["for"]): Portal => ({
  id,
  name,
  about,
  url,
  ...(only ? { for: only } : {}),
  source: { url, checked: CHECKED },
});
/** A page of the Fachbereich Wirtschaftswissenschaft, for its students only. */
const wiwi = (portal: Portal): Portal => ({ ...portal, department: "wiwi" });

export const STUDY_LINKS: readonly Portal[] = [
  wiwi(
    page(
      "studienbeginn-bachelor",
      "Studienbeginn",
      "Infos für Erstsemester im Bachelor",
      `${SERVICE}/studienbeginn/studienbeginn-bachelorstudiengaenge/`,
      ["bachelor", "minor"],
    ),
  ),
  wiwi(
    page(
      "studienbeginn-master",
      "Studienbeginn",
      "Infos für Erstsemester im Master",
      `${SERVICE}/studienbeginn/studienbeginn-masterstudiengaenge/`,
      ["master"],
    ),
  ),
  wiwi(page("studienbeginn", "Studienbeginn", "Infos für Erstsemester", `${SERVICE}/studienbeginn/`, ["teaching"])),
  wiwi(
    page(
      "faq-bachelor",
      "FAQ Bachelor",
      "Anmeldung, Tutorien, Klausuren, Orientierungsprüfung",
      `${SERVICE}/studienfachberatung/faqs-bachelor/`,
      ["bachelor", "minor", "teaching"],
    ),
  ),
  wiwi(
    page(
      "faq-master",
      "FAQ Master",
      "Anmeldung, Klausuren, Hilfsmittel, Ergebnisse",
      `${SERVICE}/studienfachberatung/faqs-master/`,
      ["master", "teaching"],
    ),
  ),
  wiwi(
    page(
      "downloads-bachelor",
      "Modulhandbuch und Pläne",
      "Downloads für den Bachelor",
      `${SERVICE}/downloads-links-studienplaene/downloads-bachelor/`,
      ["bachelor", "minor", "teaching"],
    ),
  ),
  wiwi(
    page(
      "downloads-master",
      "Modulhandbuch und Pläne",
      "Downloads für den Master",
      `${SERVICE}/downloads-links-studienplaene/downloads-master/`,
      ["master", "teaching"],
    ),
  ),
  wiwi(
    page(
      "pruefungsamt-fachbereich",
      "Prüfungsamt WiWi",
      "Fristen, Prüfungstermine, Downloads",
      "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/",
    ),
  ),
  wiwi(
    page(
      "aktuelles",
      "Aktuelles zum Studium",
      "Änderungen am Lehrangebot",
      `${SERVICE}/studienorganisation/aktuelles-zum-studium/`,
    ),
  ),
  ...DEPARTMENT_LINKS,
  page(
    "beeintraechtigung",
    "Studieren mit Beeinträchtigung",
    "Beratung, Nachteilsausgleich · Wilhelmstraße 19, Raum 3.25",
    "https://uni-tuebingen.de/studium/beratung-und-info/studieren-mit-beeintraechtigung/",
  ),
  wiwi(
    page(
      "veranstaltungen",
      "Veranstaltungen für Studierende",
      "Karrieremessen, Mentoring, mit Anmeldefristen",
      `${WIWI}/praxis-und-alumni/studierende/veranstaltungen/`,
    ),
  ),
  page(
    "career-service",
    "Career Service",
    "Praktikum, Berufseinstieg",
    "https://uni-tuebingen.de/einrichtungen/verwaltung/iii-studium-und-lehre/ueberfachliche-bildung-und-berufliche-orientierung/career-service/",
  ),
];
