/** The pages, portals and buildings of the Staatsexamen Medizin and Zahnmedizin: among them the portals their timetable and exam dates are in. */
import type { Place, Portal } from "../types";
import { tuebingen } from "./helpers";
import { CHECKED, FACHSCHAFT, FACULTY, HM, OFFICE, RP, source, ZM } from "./medizin";

const entry = (
  department: "medizin" | "zahnmedizin",
  suffix: string,
  name: string,
  about: string,
  url: string,
  holds?: Portal["holds"],
): Portal => ({
  id: `${department}-${suffix}`,
  department,
  name,
  about,
  url,
  ...(holds ? { holds } : {}),
  source: { url, checked: CHECKED },
});
/** The same page for both programmes. */
const both = (...[suffix, name, about, url, holds]: [string, string, string, string, Portal["holds"]?]) =>
  (["medizin", "zahnmedizin"] as const).map((department) => entry(department, suffix, name, about, url, holds));

export const MEDIZIN_LINKS: readonly Portal[] = [
  entry(
    "medizin",
    "studienbeginn",
    "Studienbeginn Medizin",
    "Erste Schritte im 1. Semester",
    `${HM}/info-studienanfaenger`,
  ),
  entry(
    "medizin",
    "studium",
    "Infos für Studierende",
    "Studienordnung, Studienpläne, e-Klinikheft",
    `${HM}/info-studierende`,
  ),
  entry("medizin", "pj", "Praktisches Jahr", "Termine, Registrierung, Merkblätter", `${HM}/pj`),
  entry(
    "medizin",
    "betriebsarzt",
    "Betriebsärztliche Vorsorge",
    "Pflicht vor Kursen mit Patientinnen und Patienten und vor dem PJ",
    `${HM}/betriebsarzt`,
  ),
  entry(
    "medizin",
    "landespruefungsamt",
    "Staatsprüfung beim Land",
    "Termine, Merkblätter und Anträge für M1, M2 und M3",
    `${RP}/ausbildung-medizin/`,
  ),
  entry("zahnmedizin", "studienbeginn", "Studienbeginn Zahnmedizin", "Erste Schritte im 1. Semester", `${ZM}/1fs`),
  entry(
    "zahnmedizin",
    "studium",
    "Infos für Studierende",
    "Studienordnung, Studienplan, Leitfaden",
    `${ZM}/info-studierende`,
  ),
  entry(
    "zahnmedizin",
    "landespruefungsamt",
    "Staatsprüfung beim Land",
    "Termine, Merkblätter und Anträge für Z1, Z2 und Z3",
    `${RP}/zahnmedizin/`,
  ),
  entry(
    "medizin",
    "online",
    "Medizin Online",
    "Antrag auf Zulassung zur Staatsprüfung",
    `${RP}/ausbildung-medizin/seiten/medizin-online/`,
  ),
  entry(
    "zahnmedizin",
    "online",
    "Zahnmedizin Online",
    "Antrag auf Zulassung zur Staatsprüfung",
    `${RP}/ausbildung-zahnarzt-2/zahnmedizin-online/`,
  ),
  ...both(
    "pruefungsamt",
    "Prüfungsamt der Fakultät",
    "Formular bei Krankheit, Anerkennung, Zuständigkeiten",
    `${HM}/pruefungsamt_hm-zm`,
  ),
  ...both(
    "ausland",
    "Ausland",
    "Studium, Famulatur und PJ im Ausland",
    `${FACULTY}/international/aus-tuebingen-in-die-welt`,
  ),
];

export const MEDIZIN_PORTALS: readonly Portal[] = [
  ...both(
    "moses",
    "Moses-Med",
    "Dein Stundenplan",
    "https://moses-med-uni-tuebingen.mathplan.de/moses/index.html",
    "timetable",
  ),
  entry(
    "medizin",
    "simed",
    "SIMED",
    "Kurse, Prüfungstermine, An- und Abmeldung, Ergebnisse",
    "https://simed.medizin.uni-tuebingen.de/simed/login.asp",
    "exams",
  ),
  entry(
    "medizin",
    "pj-portal",
    "PJ-Portal",
    "Registrierung und Plätze für das Praktische Jahr",
    "https://pj-portal.de/",
  ),
  entry(
    "zahnmedizin",
    "zamed",
    "ZAMED",
    "Kurse, Prüfungstermine, An- und Abmeldung, Ergebnisse",
    "https://simed.medizin.uni-tuebingen.de/simed/zalogin.asp",
    "exams",
  ),
];

export const MEDIZIN_PLACES: readonly Place[] = (["medizin", "zahnmedizin"] as const).flatMap((department) => [
  {
    id: `${department}-studium-und-lehre`,
    department,
    name: "Geissweg 5/1",
    about: "Bereich Studium und Lehre: Infodesk, Studienfachberatung, Prüfungsamt",
    address: OFFICE,
    source,
  },
  {
    id: `${department}-time`,
    department,
    name: "TIME (Gebäude 650)",
    about: "Lehr- und Lerngebäude, DocLab, Fachschaft Medizin",
    address: tuebingen("Elfriede-Aulhorn-Straße 10", "72076"),
    source: { url: FACHSCHAFT, checked: CHECKED },
  },
]);
