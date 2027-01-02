/**
 * The exam rules of the Staatsexamen Pharmazie: the university's Prüfungsordnung for the Erster Abschnitt (alternatives
 * Prüfungsverfahren, 2008, last changed 2024), which holds for the modules of the Grundstudium. The Zweiter and Dritter Abschnitt
 * follow the Approbationsordnung and the Landesprüfungsamt, so where the two differ the rule says both.
 */
import type { ExamProcedure, RuleSource } from "./types";

const FACULTY = "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet";
const INSTITUTE = `${FACULTY}/fachbereiche/pharmaziebiochemie/teilbereich-pharmazie-pharmazeutisches-institut/studium-der-pharmazie-staatsexamen`;
const STATUTES = `${FACULTY}/studium/satzungen/pharmazie-stex/`;
const LPA = "https://rp.baden-wuerttemberg.de/themen/bildung/ausbildung/ausbildung-pharmazie/";

const cite =
  (kind: RuleSource["kind"], doc: string, url: string) =>
  (ref: string): RuleSource => ({ doc, ref, kind, url });

export const poPh = cite("ordinance", "PO Pharmazie 2008", STATUTES);
export const stoPh = cite("ordinance", "StudO Pharmazie 2008", STATUTES);
export const aappo = cite("ordinance", "AAppO", "https://www.gesetze-im-internet.de/aappo/");
export const coursePage = cite("website", "Pharmazeutisches Institut, Ablauf des Studiums", `${INSTITUTE}/ablauf/`);
export const procedurePage = cite(
  "website",
  "Pharmazeutisches Institut, Alternatives Prüfungsverfahren",
  `${INSTITUTE}/alternatives-pruefungsverfahren/`,
);
export const lpaPh = cite("office", "Landesprüfungsamt", LPA);

export const PHARMAZIE_2008: ExamProcedure = {
  id: "pharmazie-po2008",
  name: "PO Pharmazie",
  withdrawal: {
    writtenWorkingDays: null,
    oralWorkingDays: null,
    saturdayCounts: true,
    wording:
      "Mit der Anmeldung zu einer Lehrveranstaltung in Alma bist du in der Regel auch verbindlich zur Prüfung angemeldet. Prüf trotzdem rechtzeitig in Alma, ob die Anmeldung zur Prüfung da ist. Eine Frist, bis zu der du dich ohne Grund abmelden kannst, nennt die Prüfungsordnung nicht",
    sources: [coursePage("Anmeldung zu Lehrveranstaltungen"), poPh("§ 11")],
  },
  // The ordinance allows 14 days, the institute asks for three working days: the earlier one, so nobody is late.
  illness: {
    sources: [poPh("§ 11 Abs. 2")],
    certificate: { workingDays: 3, sources: [coursePage("Atteste bei Krankheit")] },
  },
  noShow: { sources: [poPh("§ 11 Abs. 1 und 4")] },
  retake: {
    maxAttempts: 4,
    withinSemesters: [1],
    wording:
      "Eine nicht bestandene Prüfung wiederholst du spätestens im folgenden Semester, sonst gilt auch die Wiederholung als nicht bestanden, es sei denn, du hast das nicht zu vertreten. Nach zwei Fehlversuchen musst du die ganze Lehrveranstaltung einmal neu belegen. Fehlversuche an anderen Universitäten zählen mit. Die Abschlussprüfung Pharmazeutische Chemie lässt sich dreimal ohne neuen Kurs wiederholen. In P2 und P3 lässt sich jedes Fach zweimal wiederholen",
    graceWeeks: null,
    passedRepeatable: false,
    sources: [poPh("§ 16"), aappo("§ 15 Abs. 2 und 3")],
  },
  passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: [poPh("§ 9 Abs. 3 bis 6, § 15 Abs. 1")] },
  inspection: { withinWeeks: null, sources: [poPh("§ 18")] },
  reconsideration: null,
  disadvantage: null,
};
