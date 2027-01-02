/** The code forms of the small language subjects' catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const KLEINE_SPRACHFAECHER_SHAPES: readonly CodeShape[] = [
  {
    // Hauptfach Deutsch als Zweitsprache (Deutsches Seminar): DaZ-BA-01 to DaZ-BA-14.
    department: "germanistik",
    pattern: "DaZ-BA-(?:0[1-9]|1[0-4])",
    inText: true,
    examples: ["DaZ-BA-01", "DaZ-BA-14"],
  },
  {
    // M.A. Interkulturelle Deutsch-Französische Studien: the year in Aix-en-Provence and the one in Tübingen (EIFA-AIX-1,
    // EIFA-TÜ-1).
    department: "germanistik",
    pattern: "EIFA-(?:AIX-[1-8]|TÜ-[1-6])",
    inText: true,
    examples: ["EIFA-AIX-1", "EIFA-TÜ-6"],
  },
  {
    // Nebenfach African Literary and Cultural Studies (Englisches Seminar): ALCS-01, ALCS-03A.
    department: "anglistik",
    pattern: "ALCS-(?:0[1246]|0[35][AB])",
    inText: true,
    examples: ["ALCS-01", "ALCS-03A", "ALCS-06"],
  },
  {
    // Nebenfach Skandinavistik mit Schwerpunkt Mediävistik: SKA-BA-01, SKA-BA-06-A.
    department: "anglistik",
    pattern: "SKA-BA-(?:0[1-5]|06-[AB])",
    inText: true,
    examples: ["SKA-BA-01", "SKA-BA-06-B"],
  },
  {
    // Nebenfach Indologie: PO 2023's IND-NF-01 to -21, PO 2012's with a space (INDBN 01).
    department: "indologie",
    pattern: "IND-NF-(?:0[1-9]|1[0-9]|2[01])|INDBN 0[1-7]",
    inText: true,
    examples: ["IND-NF-01", "IND-NF-21", "INDBN 07"],
  },
  {
    // Nebenfach Judaistik: BN-Jud 1 to BN-Jud 7.
    department: "judaistik",
    pattern: "BN-Jud [1-7]",
    inText: true,
    examples: ["BN-Jud 1", "BN-Jud 7"],
  },
];
