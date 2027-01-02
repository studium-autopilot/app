/**
 * Study links ("Studium & Beratung") for MathNat departments (part 2):
 * Chemie, Mathematik, Geographie, Biochemie.
 */
import type { Portal } from "../types";
import { MNF, deptLink } from "./helpers";

const CHEM = `${MNF}/chemie`;
const MATH = `${MNF}/mathematik/fachbereich`;
const GEO = `${MNF}/geowissenschaften`;
const IFIB = `${MNF}/interfakultaere-einrichtungen/ifib`;

export const MATHNAT_LINKS_B: readonly Portal[] = [
  // Chemie
  deptLink(
    "chemie",
    "bachelor",
    "Bachelor of Science Chemie",
    "Studienbeginn, Modulhandbuch und Studienaufbau",
    `${CHEM}/lehre/waehrend-des-studiums/studiengaenge/bachelor-of-science/`,
    ["bachelor"],
  ),
  deptLink(
    "chemie",
    "lehramt",
    "Lehramt Chemie (B.Ed. / M.Ed.)",
    "Prüfungsordnungen und Modulhandbücher",
    `${CHEM}/lehre/waehrend-des-studiums/studiengaenge/lehramt/`,
    ["teaching"],
  ),
  deptLink(
    "chemie",
    "master",
    "Master of Science Chemie",
    "Studienplan, Modulhandbuch und Änderungen",
    `${CHEM}/lehre/waehrend-des-studiums/studiengaenge/master-of-science/`,
    ["master"],
  ),
  deptLink(
    "chemie",
    "pruefungsanmeldung",
    "Prüfungsanmeldung M.Sc. Chemie",
    "Formular ans Sekretariat des Instituts, möglichst fünf Wochen vorher",
    `${CHEM}/institute/chemisches-zentralinstitut/institut/pruefungsamt/`,
    ["master"],
  ),
  deptLink(
    "chemie",
    "ordnungen",
    "Prüfungsordnungen Chemie",
    "Aktuelle Satzungen und Ordnungen",
    `${CHEM}/lehre/pruefungen/pruefungsordnungen/`,
  ),
  deptLink(
    "chemie",
    "pruefungstermine",
    "Prüfungstermine Chemie",
    "Klausur- und Kolloquiumstermine",
    `${CHEM}/lehre/pruefungen/pruefungstermine/`,
  ),
  deptLink(
    "chemie",
    "pruefungsamt",
    "Prüfungsamt Chemie",
    "Zuständigkeiten und Kontakt",
    `${CHEM}/lehre/pruefungen/pruefungsamt/`,
  ),
  deptLink("chemie", "aktuelles", "Aktuelles Chemie", "Meldungen des Fachbereichs", `${CHEM}/aktuelles/`),

  // Mathematik
  deptLink(
    "mathematik",
    "studienbeginn",
    "Information für Studienanfänger",
    "Vorkurs, OMB+, Einführung und Math Hour",
    `${MATH}/studium-und-lehre/studienanfaenger/`,
  ),
  {
    ...deptLink(
      "mathematik",
      "mmp-studium",
      "Mathematical Physics",
      "Aufbau des Studiengangs, Mentoring und häufige Fragen",
      "https://www.math.uni-tuebingen.de/en/mmp",
    ),
    programmes: ["msc-mathematical-physics"],
  },
  deptLink(
    "mathematik",
    "modulhandbuecher",
    "Modulhandbücher Mathematik",
    "Aktuelle Modulhandbücher aller Studiengänge",
    `${MATH}/studium-und-lehre/studierende/modulhandbuecher/`,
  ),
  deptLink(
    "mathematik",
    "pruefungsanmeldung",
    "Prüfungsanmeldeverfahren",
    "Fristen und Ablauf in Alma und URM",
    `${MATH}/studium-und-lehre/studierende/pruefungswesen/anmeldeverfahren/`,
  ),
  deptLink(
    "mathematik",
    "faq",
    "Formulare und Erläuterungen",
    "Prüfungsformulare und FAQ",
    `${MATH}/studium-und-lehre/studierende/pruefungswesen/formulare-und-erlaeuterungen/`,
  ),
  deptLink(
    "mathematik",
    "pruefungsamt",
    "Prüfungsamt Mathematik",
    "Kontakt, Erreichbarkeit und Hinweise",
    `${MATH}/studium-und-lehre/studierende/pruefungswesen/pruefungsamt/`,
  ),
  deptLink(
    "mathematik",
    "aktuelles",
    "Aktuelles Mathematik",
    "Nachrichten und Kolloquien am Fachbereich",
    `${MATH}/aktuelles/`,
  ),

  // Geographie
  deptLink(
    "geographie",
    "studienbeginn",
    "Alles für Erstis",
    "Orientierungswoche und Ersti-Kompass (Fachschaft)",
    "https://fachschaft.geographie-tuebingen.de/alles-fuer-erstis/",
  ),
  deptLink(
    "geographie",
    "faq",
    "FAQ Geographie",
    "Häufige Fragen zum Geographiestudium (Fachschaft)",
    "https://fachschaft.geographie-tuebingen.de/faq/",
  ),
  deptLink(
    "geographie",
    "downloads-bachelor",
    "Downloads B.Sc. Geographie",
    "Modulhandbuch, PO, Formulare und FAQ-Liste",
    `${GEO}/studium/studiengaenge/geographie/bachelor-of-science/informationen-fuer-studierende-downloads/`,
    ["bachelor"],
  ),
  deptLink(
    "geographie",
    "downloads-lehramt",
    "Downloads Lehramt Geographie",
    "Studienführer, Modulhandbücher und Formulare",
    `${GEO}/studium/studiengaenge/geographie/bachelor-of-education-master-of-education-lehramt/informationen-fuer-studierende-downloads/`,
    ["teaching"],
  ),
  deptLink(
    "geographie",
    "nebenfach-downloads",
    "Downloads Nebenfach Geographie",
    "Modulübersicht, Modulhandbuch und FAQ-Liste",
    `${GEO}/studium/studiengaenge/geographie/bachelor-of-science-nebenfach/`,
    ["minor"],
  ),
  {
    ...deptLink(
      "geographie",
      "humangeographie-downloads",
      "Downloads M.A. Humangeographie",
      "Modulhandbuch, Praktikum, Geländeübung und Masterarbeit",
      `${GEO}/studium/studiengaenge/geographie/master-humangeographie/downloadbereich/`,
    ),
    programmes: ["ma-humangeographie-global-studies"],
  },
  {
    ...deptLink(
      "geographie",
      "physische-geographie-downloads",
      "Downloads M.Sc. Physische Geographie",
      "Modulhandbuch, Praktikum, Kontextfächer und Masterarbeit",
      `${GEO}/studium/studiengaenge/geographie/master-physische-geographie/downloadbereich/`,
    ),
    programmes: ["msc-physische-geographie"],
  },
  deptLink(
    "geographie",
    "pruefungsamt",
    "Prüfungsamt Geowissenschaften",
    "Zuständigkeiten und Kontakt",
    `${GEO}/studium/studienorganisation-organizing-your-studies/pruefungsamt/`,
  ),
  deptLink(
    "geographie",
    "aktuelles",
    "Aktuelles Geowissenschaften",
    "Hinweise und Termine rund ums Studium",
    `${GEO}/fachbereich/aktuelles/aktuelles-rund-ums-studium/`,
  ),

  // Biochemie
  deptLink(
    "biochemie",
    "studienbeginn",
    "Studiumsbeginn B.Sc. Biochemie",
    "Einführung und Infos für Erstsemester",
    `${IFIB}/studium/bachelor/studiumsbeginn/`,
    ["bachelor"],
  ),
  deptLink(
    "biochemie",
    "ordnungen",
    "Prüfungsordnung & Modulhandbuch",
    "Satzungen, Prüfungsorganisation und Fehlzeitenregelung",
    `${IFIB}/studium/bachelor/pruefungsordnung/`,
    ["bachelor"],
  ),
  deptLink(
    "biochemie",
    "faq-master",
    "M.Sc. Biochemistry FAQ",
    "Häufige Fragen zum Masterstudium",
    `${IFIB}/studium/master/faq/`,
    ["master"],
  ),
  deptLink(
    "biochemie",
    "pruefungen",
    "Prüfungsangelegenheiten IFIB",
    "Formulare, Prüfungsordnungen und Infos",
    `${IFIB}/studium/pruefungsangelegenheiten/`,
  ),
  deptLink("biochemie", "aktuelles", "News IFIB", "Aktuelle Meldungen des Instituts", `${IFIB}/institut/news/`),
];
