/**
 * The exam rules of the Medizinische Fakultät's two Bachelor programmes with a partner university. B.Sc. Medizintechnik (with
 * Stuttgart) follows the BRPO, except for the withdrawal, which its Besondere Teile of 2020, 2024 and 2025 count in calendar days,
 * and the retakes. B.Sc. Pflege (with the Hochschule Esslingen) has Allgemeine Teile of its own (2020, 2025): the Rahmenordnungen's
 * numbers, and other rules for the parts of the state exam, which no number here stands for.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen";
const ordinance =
  (doc: string, year: number) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url: `${AMTLBEK}/${year}/` });

export const btMt2025 = ordinance("BT B.Sc. Medizintechnik 2025", 2025);
export const btMt2024 = ordinance("BT B.Sc. Medizintechnik 2024", 2023);
export const btMt2020 = ordinance("BT B.Sc. Medizintechnik 2020", 2020);
export const atPflege2025 = ordinance("AT B.Sc. Pflege 2025", 2025);
export const btPflege2025 = ordinance("BT B.Sc. Pflege 2025", 2025);
export const atPflege2020 = ordinance("AT B.Sc. Pflege 2020", 2020);
export const btPflege2020 = ordinance("BT B.Sc. Pflege 2020", 2020);

/** The Prüfungsamt's rules stand on the programme's page at the University of Stuttgart. */
export const mtOffice = (ref: string): RuleSource => ({
  doc: "Prüfungsamt Medizintechnik",
  ref,
  kind: "office",
  url: "https://www.student.uni-stuttgart.de/studiengang/Medizintechnik-B.Sc-00002./?page=pruefungen",
});

/**
 * `brpo`, the BRPO under this programme's id, with what the Besonderer Teil changes. Only the first retake has a semester; the
 * second is due six months after a result whose day the app doesn't know.
 */
export function medizintechnik(brpo: ExamProcedure, withdrawal: RuleSource, retake: RuleSource): ExamProcedure {
  return {
    ...brpo,
    withdrawal: {
      writtenWorkingDays: null,
      oralWorkingDays: null,
      saturdayCounts: true,
      calendarDays: 7,
      retakesBinding: true,
      wording:
        "Ohne Grund abmelden: schriftliche, mündliche und praktische Prüfungen bis sieben Tage vorher in Alma, auch die aus Stuttgart. Von einer Wiederholungsprüfung lässt das Prüfungsamt nur bei Krankheit mit Attest zurücktreten",
      sources: [withdrawal, mtOffice("Rücktritte von angemeldeten Prüfungen")],
    },
    illness: { ...brpo.illness, certificate: { calendarDays: 7, sources: [mtOffice("Atteste")] } },
    retake: {
      ...brpo.retake,
      withinSemesters: [2],
      wording:
        "1. Wiederholung spätestens im 2. Semester nach der Prüfung, die 2. innerhalb von sechs Monaten nach dem Ergebnis der 1. und als mündliche Prüfung (20 bis 30 Minuten). Das Prüfungsamt meldet dich zur Wiederholung in den beiden folgenden Semestern selbst an; prüfe es in Alma",
      sources: [retake, mtOffice("Nicht bestandene Prüfungen"), ...brpo.retake.sources],
    },
  };
}

type Cite = (ref: string, page: string) => RuleSource;

/** Both Allgemeine Teile say the same in the same paragraphs; only the pages and the state exam's modules differ. */
function pflege(
  at: Cite,
  year: number,
  pages: Record<"withdrawal" | "state" | "retake" | "stateRetake" | "grades" | "inspection" | "disadvantage", string>,
): ExamProcedure {
  return {
    id: `pflege-at${year}`,
    name: `AT B.Sc. Pflege ${year}`,
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 6,
      saturdayCounts: false,
      wording:
        "Ohne Grund abmelden: schriftliche Prüfungen bis 1 Werktag vorher, mündliche und praktische bis 6 Werktage vorher, Samstage zählen nicht. Von einem Teil der staatlichen Prüfung nur aus wichtigem Grund, den du den Vorsitzenden ihres Prüfungsausschusses unverzüglich mitteilst",
      sources: [at("§ 23 Abs. 1", pages.withdrawal), at("§ 38", pages.state)],
    },
    illness: {
      certificate: null,
      wording:
        "Krank: unverzüglich schriftlich zurücktreten, mit ärztlichem Attest; in der staatlichen Prüfung mit einem qualifizierten Attest",
      sources: [at("§ 23 Abs. 2 und 4", pages.withdrawal), at("§ 38 Abs. 3", pages.state)],
    },
    noShow: { sources: [at("§ 23 Abs. 3", pages.withdrawal), at("§ 38 Abs. 5", pages.state)] },
    retake: {
      maxAttempts: 3,
      // A part of the state exam may be repeated once only, so no retake gets a semester.
      withinSemesters: [],
      wording:
        "1. Wiederholung spätestens im 2. Semester nach der Prüfung, die 2. im 4., sonst 5,0. Teile der staatlichen Prüfung nur einmal, auf Antrag bei den Vorsitzenden ihres Prüfungsausschusses",
      graceWeeks: 4,
      passedRepeatable: false,
      sources: [at("§ 27 Abs. 1, 2, 6 und 7", pages.retake), at("§ 40 Abs. 2 und 3", pages.stateRetake)],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [at("§ 21 Abs. 3, § 22", pages.grades)],
    },
    inspection: { withinWeeks: 4, sources: [at("§ 26", pages.inspection)] },
    reconsideration: { sources: [at("§ 21 Abs. 5", pages.grades)] },
    disadvantage: {
      weeksBefore: 4,
      wording:
        "Antrag bis 4 Wochen vor der Prüfung beim Prüfungsausschuss. Für die staatliche Prüfung spätestens mit dem Antrag auf Zulassung, bei den Vorsitzenden ihres Prüfungsausschusses",
      sources: [at("§ 20 Abs. 3", pages.disadvantage), at("§ 37 Abs. 2", pages.state)],
    },
  };
}

export const PFLEGE_GENERAL_PARTS: readonly ExamProcedure[] = [
  pflege(atPflege2025, 2025, {
    withdrawal: "S. 252 f.",
    state: "S. 260 f.",
    retake: "S. 254 f.",
    stateRetake: "S. 261 f.",
    grades: "S. 251 f.",
    inspection: "S. 254",
    disadvantage: "S. 251",
  }),
  pflege(atPflege2020, 2020, {
    withdrawal: "S. 881",
    state: "S. 889",
    retake: "S. 883",
    stateRetake: "S. 890",
    grades: "S. 879 f.",
    inspection: "S. 882 f.",
    disadvantage: "S. 879",
  }),
];
