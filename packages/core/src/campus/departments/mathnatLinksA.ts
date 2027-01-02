/**
 * Study links ("Studium & Beratung") for MathNat departments (part 1):
 * Informatik, Psychologie, Biologie, Physik.
 */
import type { Portal } from "../types";
import { MNF, ZPA_MNF, deptLink } from "./helpers";

const INF = `${MNF}/informatik`;
const PSY = `${MNF}/psychologie`;
const BIO = `${MNF}/biologie`;
const PHY = `${MNF}/physik`;
const READ_LEHRAMT = "2026-12-29";

export const MATHNAT_LINKS_A: readonly Portal[] = [
  // Informatik
  deptLink(
    "informatik",
    "studienbeginn",
    "Studienbeginn Informatik",
    "Vorkurs, Einführung und Stundenplan",
    `${INF}/studium/studienbeginn/informationen-fuer-studienanfaengerinnen-und-studienanfaenger/`,
  ),
  deptLink(
    "informatik",
    "faq",
    "FAQ Informatik",
    "Antworten zu Prüfungen, Modulen und Organisation",
    `${INF}/studium/studierende/faq/`,
  ),
  deptLink(
    "informatik",
    "faq-kogni",
    "FAQ Kognitionswissenschaft",
    "Fragen zu Studium, Anerkennung und Prüfungen",
    `${INF}/studium/studierende/lehre-studienorganisation/studiengaenge/kognitionswissenschaft/faq/`,
    ["bachelor", "master"],
  ),
  deptLink(
    "informatik",
    "downloads",
    "Downloads Informatik",
    "Prüfungsordnungen, Modulhandbücher und Formulare",
    `${INF}/studium/studierende/downloads/`,
  ),
  deptLink(
    "informatik",
    "lehramt",
    "Informatik Lehramt",
    "Studienberatung, Anerkennung, Übergang in den M.Ed.",
    `${INF}/studium/studierende/lehre-studienorganisation/studiengaenge/informatik-lehramt/`,
    ["teaching"],
    READ_LEHRAMT,
  ),
  deptLink(
    "informatik",
    "pruefungsamt",
    "Prüfungssekretariate Informatik",
    "Zuständigkeiten, Kontakte und Sprechzeiten",
    `${INF}/studium/studierende/personen-und-kontakte/pruefungssekretariate/`,
  ),
  deptLink(
    "informatik",
    "aktuelles",
    "Aktuelles Informatik",
    "Meldungen und Termine des Fachbereichs",
    `${INF}/aktuelles/`,
  ),

  // Psychologie
  deptLink(
    "psychologie",
    "studienbeginn",
    "Erstsemester B.Sc. & M.Sc.",
    "Einführungsprogramm und Tipps zum Studienstart",
    `${PSY}/studium/im-studium/informationen-fuer-erstsemester-bsc-und-msc/`,
  ),
  deptLink(
    "psychologie",
    "klausuren",
    "Klausuren Psychologie",
    "Termine, An-/Abmeldung und Attestregelung",
    `${PSY}/studium/im-studium/klausuren/`,
  ),
  deptLink(
    "psychologie",
    "downloads",
    "Modulhandbücher & Ordnungen",
    "Prüfungsordnungen, Modulhandbücher und Studienpläne",
    `${PSY}/studium/im-studium/modulhandbuecher-pruefungsordnungen-und-studienplaene/`,
  ),
  deptLink(
    "psychologie",
    "pruefungsamt",
    "Prüfungsamt Psychologie",
    "Kontakt, Zuständigkeiten und Formulare",
    `${PSY}/fachbereich/gremien/pruefungsamt-psychologie/`,
  ),
  deptLink("psychologie", "aktuelles", "Aktuelles Psychologie", "Meldungen des Fachbereichs", `${PSY}/aktuelles/`),

  // Biologie
  deptLink(
    "biologie",
    "studienbeginn",
    "Studienstart Biologie",
    "Ersti-Infos, Orientierung und Einstieg (Fachschaft)",
    "https://fsbiotuebingen.de/ersti-infos/",
  ),
  deptLink("biologie", "faq", "FAQs Biologie", "Allgemeine und studiengangsspezifische Fragen", `${BIO}/faqs/`),
  deptLink(
    "biologie",
    "downloads",
    "Downloads Biologie",
    "Prüfungsordnungen, Modulhandbücher und Studienpläne",
    `${BIO}/downloads/`,
  ),
  deptLink(
    "biologie",
    "pruefungsamt",
    "Prüfungsamt Biologie",
    "Zuständigkeiten, Kontakt und Einreichung",
    `${BIO}/fachbereich/pruefungsamt/`,
  ),
  deptLink(
    "biologie",
    "studium",
    "Studium Biologie",
    "Übersicht und aktuelle Meldungen zum Studium",
    `${BIO}/studium/`,
  ),

  // Physik
  deptLink(
    "physik",
    "studienbeginn",
    "Studienbeginn Physik",
    "Vorkurs, Orientierung und Campus-Infos",
    `${PHY}/studium/studienbeginn/`,
  ),
  deptLink("physik", "studium", "Studium Physik", "Überblick und Modulhandbücher", `${PHY}/studium/`),
  {
    ...deptLink(
      "physik",
      "app-studium",
      "Astro and Particle Physics",
      "Kursanmeldung, Module, Masterarbeit und Fragen zum Studiengang",
      `${PHY}/studium/studiengaenge/msc-astro-and-particle-physics/`,
    ),
    programmes: ["msc-astro-and-particle-physics"],
  },
  deptLink(
    "physik",
    "studiengaenge",
    "Studiengänge Physik",
    "Prüfungsordnungen und Unterlagen je Studiengang",
    `${PHY}/studium/studiengaenge/`,
  ),
  {
    ...deptLink(
      "physik",
      "nwt-bachelor",
      "NwT Bachelor of Education",
      "Studienverlauf, Kurse in Göppingen, Hochschule Esslingen, Fachschaft NwT",
      `${PHY}/studium/studiengaenge/bed-naturwissenschaft-und-technik-lehramt-gymnasium/`,
      undefined,
      READ_LEHRAMT,
    ),
    programmes: ["bed-nwt"],
  },
  {
    ...deptLink(
      "physik",
      "nwt-master",
      "NwT Master of Education",
      "Studienverlauf, Schulpraxissemester, Masterarbeit",
      `${PHY}/studium/studiengaenge/med-naturwissenschaft-und-technik-lehramt-gymnasium/`,
      undefined,
      READ_LEHRAMT,
    ),
    programmes: ["med-nwt"],
  },
  deptLink(
    "physik",
    "pruefungsamt",
    "Prüfungsamt (MathNat)",
    "Zuständigkeiten, Fristen und Kontakt",
    `${ZPA_MNF}/zustaendigkeiten/`,
  ),
];
