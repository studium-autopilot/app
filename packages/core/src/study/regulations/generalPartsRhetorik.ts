/**
 * Allgemeine Rhetorik's exam rules where they differ from the Rahmenordnung its B.A. follows. Each with its paragraph and the page
 * it stands on (read 13.12.2026).
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/**
 * The Besondere Teile (PO 2023 and 2026, Hauptfach and Nebenfach) move the KRPO's retake deadlines forward, "abweichend von § 26
 * Abs. 2": the first retake by the first semester after the failed attempt, the second by the second.
 */
const RHETORIK_RETAKES: readonly RuleSource[] = [
  { doc: "BT Hauptfach Allgemeine Rhetorik 2026", ref: "§ 8", page: "S. 13", kind: "ordinance", url: `${AMTLBEK}2026/` },
  { doc: "BT Nebenfach Allgemeine Rhetorik 2026", ref: "§ 7", page: "S. 17", kind: "ordinance", url: `${AMTLBEK}2026/` },
  { doc: "BT Hauptfach Allgemeine Rhetorik 2023", ref: "§ 8", page: "S. 634", kind: "ordinance", url: `${AMTLBEK}2022/` },
  { doc: "BT Nebenfach Allgemeine Rhetorik 2023", ref: "§ 6", page: "S. 696", kind: "ordinance", url: `${AMTLBEK}2022/` },
];

/** The KRPO 2021 procedure with Rhetorik's retake deadlines. */
export function withRhetorikRetakes(krpo: ExamProcedure): ExamProcedure {
  return { ...krpo, retake: { ...krpo.retake, withinSemesters: [1, 2], sources: [...krpo.retake.sources, ...RHETORIK_RETAKES] } };
}
