/**
 * The exam rules of the two degrees for the Protestant ministry: the church's Prüfungsordnung I of 2010 (as amended in 2025) and
 * the faculty's Diplom ordinance of 2019. Both set no day to withdraw from a module exam, so these are words here and give no exam
 * a date: Alma's period holds for module exams, the Geschäftsstelle Examen for the Zwischenprüfung and the final exam.
 */
import type { ExamProcedure, RuleSource } from "./types";

const ORDINANCES =
  "https://uni-tuebingen.de/fakultaeten/evangelisch-theologische-fakultaet/studium/studien-und-pruefungsordnungen/";

/** The church's collection of laws, where the version in force stands. */
export const po1 = (ref: string): RuleSource => ({
  doc: "PO I 2010",
  ref,
  kind: "ordinance",
  url: "https://www.kirchenrecht-ekwue.de/document/17256",
});
export const diplom = (ref: string, page: string): RuleSource => ({
  doc: "PO Diplom Evangelische Theologie 2019",
  ref,
  page,
  kind: "ordinance",
  url: ORDINANCES,
});
export const examOffice = (ref: string): RuleSource => ({
  doc: "Geschäftsstelle Examen",
  ref,
  kind: "office",
  url: "https://www.evstift.de/studienbegleitung/geschaeftsstelle-examen",
});
export const almaFaq = (ref: string): RuleSource => ({
  doc: "Alma-Hinweise der Evangelisch-Theologischen Fakultät",
  ref,
  kind: "office",
  url: "https://uni-tuebingen.de/fakultaeten/evangelisch-theologische-fakultaet/studium/semester-und-studienplanung/alma/",
});

const WITHDRAWAL =
  "Modulprüfungen am Semesterende: an- und abmelden in Alma bis zur vorletzten Vorlesungswoche, Seminararbeiten bis zum Ende des Semesters. Von der Zwischenprüfung kannst du bis zum Beginn ihrer ersten Prüfung zurücktreten, vom Examen bis zum Beginn der ersten Klausur; dann schreibst du auch die Hausarbeit neu";
const illness = (to: string) =>
  `Krank in der Zwischenprüfung oder im Examen: unverzüglich schriftlich ${to} melden, mit ärztlichem Attest; ein amtsärztliches kann verlangt werden`;
const BIG_EXAMS =
  "Zwischenprüfung: ein nicht bestandener Teil einmal, zum folgenden Termin; die ganze Prüfung einmal, spätestens nach einem Jahr. Examen: ein oder zwei nicht bestandene Fächer einmal im folgenden Semester; das ganze Examen einmal, nach einem bis zwei Jahren. Fehlt nur die Hausarbeit, schreibst du sie innerhalb eines halben Jahres über ein anderes Thema neu, nur einmal";

export const EVTHEOL_PO_I: ExamProcedure = {
  id: "evtheol-po1-2010",
  name: "PO I",
  withdrawal: {
    writtenWorkingDays: null,
    oralWorkingDays: null,
    saturdayCounts: true,
    wording: WITHDRAWAL,
    sources: [po1("§ 8 Abs. 2"), almaFaq("Prüfungsanmeldung")],
  },
  illness: { wording: illness("bei der Geschäftsstelle Examen"), sources: [po1("Zu § 8, Nr. 8.1")], certificate: null },
  noShow: { sources: [po1("§ 6, § 8 Abs. 1")] },
  // The PO I says nothing on repeating a module exam, so no number holds for every exam.
  retake: {
    maxAttempts: null,
    withinSemesters: [],
    wording: `${BIG_EXAMS}. Wie oft du eine Modulprüfung wiederholen darfst, sagt die PO I nicht: frag die Lehrenden oder das Studiendekanat`,
    graceWeeks: null,
    passedRepeatable: false,
    sources: [po1("§§ 23, 24, § 32 Abs. 6, §§ 37, 38")],
  },
  passing: { passedUpTo: 4, averageDecimals: 1, averageCut: true, sources: [po1("§ 13")] },
  inspection: { withinWeeks: null, sources: [po1("§ 15")] },
  reconsideration: {
    wording:
      "Einwände gegen den Ablauf der Zwischenprüfung oder des Examens innerhalb von 48 Stunden beim Vorsitz des Prüfungsausschusses. Die Prüfungsakten kannst du innerhalb eines Jahres nach dem Abschluss einsehen, auf schriftlichen Antrag",
    sources: [po1("§ 7 Abs. 1, § 15")],
  },
  disadvantage: { weeksBefore: null, sources: [po1("§ 9 Abs. 2, § 20 Abs. 2")] },
};

export const EVTHEOL_DIPLOM_2019: ExamProcedure = {
  id: "evtheol-diplom2019",
  name: "PO Diplom 2019",
  withdrawal: { ...EVTHEOL_PO_I.withdrawal, sources: [diplom("§ 8", "S. 346 f."), almaFaq("Prüfungsanmeldung")] },
  illness: {
    wording: illness("dem Prüfungsausschuss"),
    sources: [diplom("§ 8 Abs. 2", "S. 346 f.")],
    certificate: null,
  },
  noShow: { sources: [diplom("§ 6, § 8 Abs. 1", "S. 345 f.")] },
  // Three attempts at a module exam, two at a part of the Zwischenprüfung: no number holds for every exam.
  retake: {
    maxAttempts: null,
    attemptsAtMost: 3,
    withinSemesters: [],
    wording: `Modulprüfungen zweimal, jeweils zum folgenden Prüfungstermin. ${BIG_EXAMS}`,
    graceWeeks: null,
    passedRepeatable: false,
    sources: [diplom("§§ 13, 25, 26", "S. 348, 355"), diplom("§ 33 Abs. 7, §§ 38, 39", "S. 359, 362 f.")],
  },
  passing: { passedUpTo: 4, averageDecimals: 1, averageCut: true, sources: [diplom("§ 14", "S. 348 f.")] },
  inspection: { withinWeeks: 4, sources: [diplom("§ 17", "S. 350")] },
  reconsideration: {
    wording:
      "Einwände gegen den Ablauf der Zwischenprüfung oder des Examens innerhalb von 48 Stunden beim Vorsitz des Prüfungsausschusses",
    sources: [diplom("§ 7", "S. 346")],
  },
  disadvantage: {
    weeksBefore: null,
    sources: [diplom("§ 2 Abs. 3, § 9", "S. 341, 347"), diplom("§ 22 Abs. 2", "S. 353")],
  },
};
