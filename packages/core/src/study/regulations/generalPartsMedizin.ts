/**
 * The Medizinische Fakultät's own exam rules for the Staatsexamen programmes: the Studienordnung Humanmedizin (2016, in the version of
 * 2022) and the Studienordnung Zahnmedizin (2022). They hold for the university's exams only. The state exams follow the
 * Approbationsordnungen and the Landesprüfungsamt, so most rules are words here (`wording`) and give no exam a date.
 */
import type { ExamProcedure, RuleSource } from "./types";

const FACULTY = "https://www.medizin.uni-tuebingen.de/de/medizinische-fakultaet/studium-und-lehre/studiengaenge";
const LPA = "https://rp.baden-wuerttemberg.de/themen/bildung/ausbildung";

const ordinance =
  (doc: string, url: string) =>
  (ref: string, page?: string): RuleSource => ({ doc, ref, ...(page ? { page } : {}), kind: "ordinance", url });
const office =
  (doc: string, url: string) =>
  (ref: string): RuleSource => ({ doc, ref, kind: "office", url });

export const stoHm = ordinance("StO Humanmedizin 2016", `${FACULTY}/humanmedizin/info-studierende`);
export const stoHm2022 = ordinance("StO Humanmedizin, Änderung 2022", `${FACULTY}/humanmedizin/info-studierende`);
export const stoZm = ordinance("StO Zahnmedizin 2022", `${FACULTY}/zahnmedizin/info-studierende`);
export const stoPj = ordinance("PJ-Studienordnung 2025", `${FACULTY}/humanmedizin/pj`);
export const aeappro = ordinance("ÄApprO", "https://www.gesetze-im-internet.de/_appro_2002/");
export const zappro = ordinance("ZApprO", "https://www.gesetze-im-internet.de/zappro/");
export const pjPage = office("PJ-Seite der Medizinischen Fakultät", `${FACULTY}/humanmedizin/pj`);
export const abroadPage = office(
  "Auslandsseite der Medizinischen Fakultät",
  "https://www.medizin.uni-tuebingen.de/de/medizinische-fakultaet/studium-und-lehre/international/aus-tuebingen-in-die-welt",
);
export const lpaHm = office("Landesprüfungsamt", `${LPA}/ausbildung-medizin/`);
export const lpaZm = office("Landesprüfungsamt", `${LPA}/zahnmedizin/`);
const handbook = office("e-Klinikheft der Medizinischen Fakultät", `${FACULTY}/humanmedizin/info-studierende`);

const examsOffice = office("Prüfungsamt der Medizinischen Fakultät", `${FACULTY}/humanmedizin/pruefungsamt_hm-zm`);

const STATE_EXAM_DISADVANTAGE =
  "Antrag spätestens vier Wochen vor der Prüfung beim Prüfungsausschuss der Fakultät. In den Staatsprüfungen nur beim Landesprüfungsamt und spätestens mit dem Antrag auf Zulassung (10. Januar oder 10. Juni)";

export const HUMANMEDIZIN_2022: ExamProcedure = {
  id: "humanmedizin-sto2022",
  name: "StO Humanmedizin",
  withdrawal: {
    writtenWorkingDays: null,
    oralWorkingDays: null,
    saturdayCounts: true,
    wording:
      "Ohne Grund abmelden nur im An- und Abmeldezeitraum, der in SIMED steht. Wer sich vom Haupttermin abmeldet, darf nicht an der Nachprüfung teilnehmen. Zu den zentralen Prüfungen deines Fachsemesters bist du automatisch angemeldet",
    sources: [stoHm("§ 12 Abs. 3, § 13 Abs. 1", "S. 342"), handbook("S. 21 f.")],
  },
  illness: {
    wording:
      "Krank: das Formular zur Prüfungsunfähigkeit aus SIMED am Prüfungstag ärztlich unterschreiben lassen und spätestens 3 Tage nach der Prüfung im Bereich Studium und Lehre abgeben oder vorab mailen; andere Atteste erkennt die Fakultät nicht an. In einer Staatsprüfung die Gründe unverzüglich dem Landesprüfungsamt mitteilen",
    sources: [stoHm2022("§ 24 Abs. 3", "S. 679"), handbook("S. 21"), aeappro("§ 18")],
    certificate: null,
  },
  noShow: {
    wording: "Unentschuldigt gefehlt: Das zählt als Fehlversuch",
    sources: [stoHm("§ 24 Abs. 3 S. 2", "S. 347")],
  },
  // Three attempts, and once in the whole study a fourth: no number holds for every exam.
  retake: {
    maxAttempts: null,
    attemptsAtMost: 4,
    withinSemesters: [],
    wording:
      "Jede Prüfung der Fakultät lässt sich zweimal wiederholen und muss bestanden sein: in der Vorklinik 18 Monate, in der Klinik 24 Monate nach Beginn der Lehrveranstaltung. Verlängerung auf Antrag möglich, etwa bei langer Krankheit oder Pflege. Einmal im ganzen Studium gibt es einen vierten Versuch: innerhalb eines Monats nach dem Ergebnis im Bereich Studium und Lehre anmelden, dann zum nächsten Termin. Ist eine Prüfung endgültig nicht bestanden, erlischt der Prüfungsanspruch. Staatsprüfungen: zweimal, das Landesprüfungsamt lädt selbst zum nächsten Termin",
    graceWeeks: null,
    passedRepeatable: false,
    sources: [
      stoHm("§ 17 Abs. 1, 4 bis 7, § 20", "S. 344 ff."),
      stoHm2022("§ 17 Abs. 2", "S. 676"),
      aeappro("§ 20 Abs. 1 und 2"),
    ],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 1,
    averageCut: false,
    wording:
      "Multiple-Choice-Klausuren: bestanden ab 60 % oder wenn du höchstens 20 % unter dem Schnitt derer liegst, die zum ersten Mal mitschreiben, nie unter 50 %; in Nachprüfungen gilt das nicht. Mit Note bestanden bis 4,0",
    sources: [stoHm2022("§ 16 Abs. 4", "S. 676"), stoHm("§ 11 Abs. 2", "S. 342")],
  },
  inspection: { withinWeeks: null, sources: [stoHm2022("§ 16 Abs. 5", "S. 676")] },
  reconsideration: {
    wording:
      "Einspruch gegen die Bewertung innerhalb von 10 Werktagen (Samstage zählen nicht) schriftlich beim Prüfungsamt der Fakultät",
    sources: [stoHm2022("§ 16 Abs. 5", "S. 676")],
  },
  disadvantage: {
    weeksBefore: 4,
    weeksBeforeOf: { "HM-M1": 0, "HM-M2": 0, "HM-M3": 0 },
    wording: STATE_EXAM_DISADVANTAGE,
    sources: [stoHm2022("§ 19a Abs. 2", "S. 678"), aeappro("§ 11a Abs. 2")],
  },
};

export const ZAHNMEDIZIN_2022: ExamProcedure = {
  id: "zahnmedizin-sto2022",
  name: "StO Zahnmedizin",
  withdrawal: {
    writtenWorkingDays: null,
    oralWorkingDays: null,
    saturdayCounts: true,
    wording:
      "Anmelden in ZAMED mindestens zwei Wochen vor der Prüfung; ohne Grund abmelden nur, solange der Meldezeitraum läuft. Zur Nachprüfung darf, wer am Haupttermin teilgenommen oder entschuldigt gefehlt hat",
    sources: [stoZm("§ 9 Abs. 1, § 10 Abs. 1", "S. 648 f."), stoZm("§ 21 Abs. 1", "S. 657")],
  },
  illness: {
    wording:
      "Krank: unverzüglich schriftlich beim Prüfungsausschuss zurücktreten, mit dem ärztlich unterschriebenen Formular zur Prüfungsunfähigkeit von der Seite des Prüfungsamts. In einer Staatsprüfung die Gründe unverzüglich dem Landesprüfungsamt mitteilen",
    sources: [stoZm("§ 21 Abs. 2 und 4", "S. 657"), examsOffice("Wichtige Dokumente"), zappro("§ 26 Abs. 1")],
    certificate: null,
  },
  noShow: { sources: [stoZm("§ 21 Abs. 3, § 22 Abs. 1", "S. 657 f.")] },
  // Courses with patients allow only the whole course again, so no number holds for every exam.
  retake: {
    maxAttempts: null,
    withinSemesters: [],
    wording:
      "Prüfungen lassen sich zweimal wiederholen, zum nächstmöglichen Termin. Nach Beginn der Lehrveranstaltung müssen sie bestanden sein: in der Vorklinik und in den zahnmedizinischen Kursen innerhalb von 18 Monaten, in den übrigen medizinischen Fächern innerhalb von 24. Praktische und mündliche Prüfungen in Kursen mit Patientinnen und Patienten lassen sich nicht einzeln wiederholen, sondern nur der ganze Kurs, einmal und im Folgesemester. Verlängerung auf Antrag möglich. Ist eine Prüfung endgültig nicht bestanden, erlischt der Prüfungsanspruch. Staatsprüfungen: jeder Teil zweimal, das Landesprüfungsamt lädt selbst zum nächsten Termin",
    graceWeeks: null,
    passedRepeatable: false,
    sources: [stoZm("§ 15 Abs. 4, § 24 Abs. 1, 2, 4 und 5", "S. 653, 658 f."), zappro("§§ 38, 54, 78")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 1,
    averageCut: true,
    wording: "Fast alle Prüfungen sind unbenotet: bestanden oder nicht bestanden. Mit Note bestanden bis 4,0",
    sources: [stoZm("§ 16 Abs. 1", "S. 653 f.")],
  },
  inspection: { withinWeeks: 4, sources: [stoZm("§ 27 Abs. 2", "S. 660")] },
  reconsideration: { sources: [stoZm("§ 16", "S. 654")] },
  disadvantage: {
    weeksBefore: 4,
    weeksBeforeOf: { "ZM-Z1": 0, "ZM-Z2": 0, "ZM-Z3": 0 },
    wording: STATE_EXAM_DISADVANTAGE,
    sources: [stoZm("§ 28 Abs. 2", "S. 661"), zappro("§ 22 Abs. 2")],
  },
};
