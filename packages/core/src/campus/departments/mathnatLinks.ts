/**
 * Study links ("Studium & Beratung") for all 8 MathNat departments.
 */
import type { Portal } from "../types";
import { MNF, ZPA_MNF, deptLink } from "./helpers";

const INF = `${MNF}/informatik`;
const PSY = `${MNF}/psychologie`;
const BIO = `${MNF}/biologie`;
const PHY = `${MNF}/physik`;
const CHEM = `${MNF}/chemie`;
const MATH = `${MNF}/mathematik/fachbereich`;
const GEO = `${MNF}/geowissenschaften`;
const IFIB = `${MNF}/interfakultaere-einrichtungen/ifib`;

export const MATHNAT_LINKS: readonly Portal[] = [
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
  deptLink(
    "physik",
    "studiengaenge",
    "Studiengänge Physik",
    "Prüfungsordnungen und Unterlagen je Studiengang",
    `${PHY}/studium/studiengaenge/`,
  ),
  deptLink(
    "physik",
    "pruefungsamt",
    "Prüfungsamt (MathNat)",
    "Zuständigkeiten, Fristen und Kontakt",
    `${ZPA_MNF}/zustaendigkeiten/`,
  ),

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
