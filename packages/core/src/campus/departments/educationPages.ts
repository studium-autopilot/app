/**
 * Pages, buildings and the programmes' families for the education programmes: the Institut für Erziehungswissenschaft's masters,
 * the Hector-Institut für Empirische Bildungsforschung and the M.Sc. Schulpsychologie (their offices: `educationContacts.ts`, `hectorInstitutContacts.ts`).
 * A family is a programme's id without the PO. Read on the university's pages on 02.01.2027.
 */
import type { Place, Portal } from "../types";
import { deptLink, deptPlace, deptPortal, MNF, slots, tuebingen, WISO_SOZ, ZPA_WISO } from "./helpers";

export const READ = "2027-01-02";

export const IFE = `${WISO_SOZ}/erziehungswissenschaft`;
export const HIB = `${WISO_SOZ}/hector-institut-fuer-empirische-bildungsforschung`;
export const PSY = `${MNF}/psychologie`;

const EBPP = "empirische-bildungsforschung-und-paedagogische-psychologie";
const FESA = "ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit";
const SFSE = "ma-schulforschung-und-schulentwicklung";
export const EBPP_BSC = [`bsc-${EBPP}`];
export const EBPP_MSC = [`msc-${EBPP}`];
export const SCHULMANAGEMENT = ["ma-schulmanagement-und-leadership"];
export const SCHULPSYCHOLOGIE = ["msc-schulpsychologie"];
export const BILDUNG = ["ma-bildung-und-erziehung-kultur-politik-gesellschaft"];
export const ERWACHSENENBILDUNG = ["ma-erwachsenenbildung-weiterbildung"];
export const SOZIALPAEDAGOGIK = [FESA, `${FESA}-teilzeit`];
export const SCHULFORSCHUNG = [SFSE, `${SFSE}-teilzeit`];

/** An entry as read on `READ`, for these programmes only. */
const read = <T extends Portal | Place>(entry: T, programmes?: readonly string[]): T => ({
  ...entry,
  ...(programmes ? { programmes } : {}),
  source: { ...entry.source, checked: READ },
});
const ife = (programmes: readonly string[] | undefined, suffix: string, name: string, about: string, path: string) =>
  read(deptLink("erziehungswissenschaft", suffix, name, about, `${IFE}/${path}`, ["master"]), programmes);
const hib = (programmes: readonly string[] | undefined, suffix: string, name: string, about: string, url: string) =>
  read(deptLink("hector-institut", suffix, name, about, url), programmes);

const EB = "abteilungen/erwachsenenbildung-weiterbildung/lehre-der-abteilung-erwachsenenbildungweiterbildung";
const SFSE_PAGE = "abteilungen/schulpaedagogik/masterstudiengang-schulforschung-und-schulentwicklung";
const BSC = `${HIB}/studium/bachelor-ebpp`;
const MSC = `${HIB}/studium/master-ebpp`;
const SML = `${HIB}/studium/master-schulmanagement`;

export const EDUCATION_LINKS: readonly Portal[] = [
  // Institut für Erziehungswissenschaft: each master's own pages, beside the Institute's for everyone
  ife(
    BILDUNG,
    "bildung-master",
    "M.A. Bildung und Erziehung",
    "Aufbau, Module und Ansprechpersonen",
    "abteilungen/allgemeine-paedagogik/masterstudiengang/",
  ),
  ife(
    ERWACHSENENBILDUNG,
    "erwachsenenbildung-master",
    "M.A. Erwachsenenbildung",
    "Aufbau, Module und Ansprechpersonen",
    `${EB}/masterstudiengang/`,
  ),
  ife(
    ERWACHSENENBILDUNG,
    "erwachsenenbildung-faq",
    "FAQ Erwachsenenbildung",
    "Häufige Fragen zum Studiengang",
    `${EB}/masterstudiengang/faqs/`,
  ),
  ife(
    SOZIALPAEDAGOGIK,
    "sozialpaedagogik-master",
    "M.A. Sozialpädagogik",
    "Aufbau, Module und Ansprechpersonen",
    "abteilungen/sozialpaedagogik/masterstudiengang/",
  ),
  ife(
    SOZIALPAEDAGOGIK,
    "anerkennung-master",
    "Staatliche Anerkennung",
    "Wie du sie im Studium nachholst",
    "abteilungen/sozialpaedagogik/masterstudiengang/hinweis-zur-staatlichen-anerkennung/",
  ),
  ife(
    SCHULFORSCHUNG,
    "schulforschung-master",
    "M.A. Schulforschung",
    "Hinweise zu Modulen, Prüfungen und Hausarbeiten",
    `${SFSE_PAGE}/informationen-fuer-studierende/`,
  ),
  ife(
    SCHULFORSCHUNG,
    "schulforschung-downloads",
    "Formulare Schulforschung",
    "Flyer, Dokumente und Formulare",
    `${SFSE_PAGE}/flyer-dokumente-formulare/`,
  ),
  ife(
    undefined,
    "masterarbeit-downloads",
    "Masterarbeit: Vorgaben (IfE)",
    "Informationsblätter zu Form und Prüfungsanspruch",
    "downloads/informationsblaetter/",
  ),

  // Hector-Institut
  hib(EBPP_BSC, "ebpp-bachelor", "B.Sc. EBPP", "Studieninhalte und Ansprechpersonen", `${BSC}/`),
  hib(
    EBPP_BSC,
    "bachelor-studiengaenge",
    "Studienplan B.Sc. EBPP",
    "Module und Studienverlauf beider POs",
    `${BSC}/studienplan/`,
  ),
  hib(EBPP_BSC, "faq-bachelor", "FAQ B.Sc. EBPP", "Häufige Fragen zum Studium", "https://uni-tuebingen.de/de/153306"),
  hib(
    EBPP_BSC,
    "downloads-bachelor",
    "Downloads B.Sc. EBPP",
    "Prüfungsordnungen und Modulhandbücher",
    `${BSC}/downloads/`,
  ),
  hib(
    EBPP_BSC,
    "bachelor-ausland",
    "Auslandssemester (B.Sc.)",
    "Partnerhochschulen und Ablauf",
    `${BSC}/studieren-im-ausland/`,
  ),
  hib(EBPP_MSC, "ebpp-master", "M.Sc. EBPP", "Studieninhalte und Ansprechpersonen", `${MSC}/`),
  hib(
    EBPP_MSC,
    "master-studiengaenge",
    "Studienplan M.Sc. EBPP",
    "Module und Studienverlauf",
    "https://uni-tuebingen.de/de/80736",
  ),
  hib(EBPP_MSC, "faq-master", "FAQ M.Sc. EBPP", "Häufige Fragen zum Studium", "https://uni-tuebingen.de/de/93448"),
  hib(
    EBPP_MSC,
    "downloads-master",
    "Downloads M.Sc. EBPP",
    "Prüfungsordnungen und Modulhandbücher",
    `${MSC}/downloads/`,
  ),
  hib(EBPP_MSC, "master-ausland", "Auslandssemester (M.Sc.)", "Planung und Beratung", `${MSC}/studieren-im-ausland/`),
  hib(
    SCHULMANAGEMENT,
    "schulmanagement-studium",
    "Ablauf Schulmanagement",
    "Präsenzwochenenden, Webinare und Module",
    `${SML}/studieninhalte/`,
  ),
  hib(
    SCHULMANAGEMENT,
    "schulmanagement-faq",
    "FAQ Schulmanagement",
    "Gebühren, Beurlaubung, Termine neben der Arbeit",
    `${SML}/faq/`,
  ),
  hib(
    SCHULMANAGEMENT,
    "schulmanagement-downloads",
    "Downloads Schulmanagement",
    "Prüfungsordnungen und Modulhandbücher",
    `${SML}/downloads/`,
  ),
  hib(
    SCHULMANAGEMENT,
    "schulmanagement-aktuelles",
    "Angebote und Alumni",
    "Podien, Austauschgruppen, Alumni-Tage",
    `${SML}/angebote-fuer-studierende-und-alumni/`,
  ),
  hib(
    undefined,
    "pruefungsamt",
    "Prüfungsamt (ZPA)",
    "Anmeldefristen und Kontakt",
    `${ZPA_WISO}/fachbereich-sozialwissenschaften/erziehungswissenschaft/`,
  ),

  // Psychologie
  read(
    deptLink(
      "psychologie",
      "schulpsychologie-master",
      "M.Sc. Schulpsychologie",
      "Aufbau, Praktikum und Ansprechpersonen",
      `${PSY}/arbeitsbereiche/schulpsychologie/studium/`,
    ),
    SCHULPSYCHOLOGIE,
  ),
];

export const EDUCATION_PLACES: readonly Place[] = [
  read(
    deptPlace(
      "hector-institut",
      "europastrasse-6",
      "Hector-Institut, Europastraße",
      "Studienfachberatung, Lehre, Fachschaft",
      tuebingen("Europastraße 6", "72072"),
      `${HIB}/kontakt/`,
    ),
  ),
  read(
    deptPlace(
      "hector-institut",
      "walter-simon-strasse-12",
      "Hector-Institut, Walter-Simon-Straße",
      "Zweiter Standort des Instituts",
      tuebingen("Walter-Simon-Straße 12", "72072"),
      `${HIB}/kontakt/`,
    ),
  ),
  read(
    deptPlace(
      "hector-institut",
      "alte-aula",
      "Alte Aula (Bibliothek)",
      "Bibliothek der Institute für Erziehungswissenschaft",
      tuebingen("Münzgasse 30", "72070"),
      `${HIB}/studium/bibliothek/`,
      slots([1, 2, 3, 4, 5], "09:00", "20:30"),
    ),
  ),
];

export const EDUCATION_PORTALS: readonly Portal[] = [
  read(
    deptPortal(
      "hector-institut",
      "bibliothek",
      "Bibliothek Erziehungswissenschaft",
      "Alte Aula, Münzgasse 30 · Bestand & Ausleihe",
      `${HIB}/studium/bibliothek/`,
    ),
  ),
];
