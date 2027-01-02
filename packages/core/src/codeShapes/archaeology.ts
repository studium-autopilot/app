/** The code forms of the archaeologies (Klassische Archäologie, Archaeological Sciences), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ARCHAEOLOGY_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Klassische Archäologie: KLA-BA-01 to 13, the second import module in two forms (07-A, 07-B), the Nebenfach's own 11-N and
    // 12-N; KLA-BA-08-2012 is the older version's module of 12 CP, which both versions print as KLA-BA-08.
    department: "klassische-archaeologie",
    pattern: "KLA-BA-(?:07-[AB]|08-2012|1[12]-N|0[1-9]|1[0-3])",
    inText: true,
    examples: ["KLA-BA-01", "KLA-BA-07", "KLA-BA-07-A", "KLA-BA-08", "KLA-BA-08-2012", "KLA-BA-12-N", "KLA-BA-13"],
  },
  {
    // M.A. Klassische Archäologie: KLA-MA-15 to 23.
    department: "klassische-archaeologie",
    pattern: "KLA-MA-(?:1[5-9]|2[0-3])",
    inText: true,
    examples: ["KLA-MA-15", "KLA-MA-23"],
  },
  {
    // M.Sc. Archaeological Sciences and Human Evolution: ASHE-1a to ASHE-9g, one letter per specialisation, and three without.
    department: "naturwissenschaftliche-archaeologie",
    pattern: "ASHE-(?:1[ab]|[36-9][a-g]|1[0-2]|[245])",
    inText: true,
    examples: ["ASHE-1a", "ASHE-3g", "ASHE-5", "ASHE-9e", "ASHE-10", "ASHE-12"],
  },
  {
    // M.Sc. Palaeolithic Archaeology, printed with a space: "ART 01" is an ordinary word with a number outside it.
    department: "naturwissenschaftliche-archaeologie",
    pattern: "ART (?:04[a-f]|0[1-35]|14)",
    inText: false,
    examples: ["ART 01", "ART 04f", "ART 14"],
  },
  {
    // The Nebenfächer Naturwissenschaftliche Archäologie (BNWA-1 to 10) and Paläoanthropologie, whose ordinance prints bare numbers
    // and whose sister's handbook cites them as PAL-1.
    department: "naturwissenschaftliche-archaeologie",
    pattern: "BNWA-(?:8[a-d]|9[a-e]|10|[1-7])|PAL-(?:10|[1-9])",
    inText: true,
    examples: ["BNWA-1", "BNWA-8d", "BNWA-9e", "BNWA-10", "PAL-1", "PAL-10"],
  },
];
