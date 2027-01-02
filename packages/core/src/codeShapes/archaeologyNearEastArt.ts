/**
 * The code forms of the archaeology, Ancient Near East, art history and anthropology catalogs of 2020 to 2025 and of three small
 * medical Masters, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained).
 */
import type { CodeShape } from "../moduleCodeShapes";

export const ARCHAEOLOGY_NEAR_EAST_ART_SHAPES: readonly CodeShape[] = [
  {
    // Institut für die Kulturen des Alten Orients: Ägyptologie (one module smaller in the Nebenfach, -NF) and Vorderasiatische Archäologie.
    department: "ianes",
    pattern: "ÄGY-BA-(?:09-NF|0[1-9]|1[0-2])|VAA-BA-(?:0[1-9]|1[0-5])",
    inText: true,
    examples: ["ÄGY-BA-01", "ÄGY-BA-09-NF", "ÄGY-BA-12", "VAA-BA-01", "VAA-BA-15"],
  },
  {
    // The B.A. Sprachen, Geschichte und Kulturen des Nahen Ostens and the M.A. Islamwissenschaft.
    department: "islamwissenschaft",
    pattern: "ISL-(?:BA-(?:0[1-9]|1[0-5])|MA-(?:0[1-9]|1[01]))",
    inText: true,
    examples: ["ISL-BA-01", "ISL-BA-15", "ISL-MA-11"],
  },
  {
    department: "ethnologie",
    pattern: "ETH-MA-0[1-8]",
    inText: true,
    examples: ["ETH-MA-01", "ETH-MA-08"],
  },
  {
    department: "kunstgeschichte",
    pattern: "KUG-MA-0[1-8]",
    inText: true,
    examples: ["KUG-MA-01", "KUG-MA-08"],
  },
  {
    // Ur- und Frühgeschichte's Masters: UFG_MA_1 to 10, AdM_MA_1 to 11 (Archäologie des Mittelalters und der Neuzeit) and M.A.
    // Archaeology, printed with the degree's dots and a space and a letter per field (Arch-M.A. 3a).
    department: "ufg",
    pattern: "UFG_MA_(?:10|[1-9])|AdM_MA_(?:1[01]|[1-9])|Arch-M\\.A\\. (?:[35][a-e]|1[01]|[1246-9])",
    inText: true,
    examples: ["UFG_MA_1", "UFG_MA_10", "AdM_MA_11", "Arch-M.A. 3a", "Arch-M.A. 10"],
  },
  {
    // The university's Profillinie Museum & Sammlungen, one module set for every Master that offers it. The M.A. Empirische
    // Kulturwissenschaft writes the same codes behind its prefix, so they count only where the student's own catalog has them.
    department: "phil",
    pattern: "MA-MuSa-0[1-3]",
    inText: false,
    examples: ["MA-MuSa-01", "MA-MuSa-03"],
  },
  {
    // M.A. Comparative & Middle East Politics and Society: the handbook prints 1 to 13, two of them as a and b.
    department: "politikwissenschaft",
    pattern: "CMEPS-(?:[56][ab]|1[0-3]|[1-47-9])",
    inText: true,
    examples: ["CMEPS-1", "CMEPS-5a", "CMEPS-13"],
  },
  {
    // M.Sc. Infection Biology and Control: the year or the thesis (4) and a number. A WiWi code can have the form, so not in text.
    department: "infection-biology-and-control",
    pattern: "IBC(?:[1-3]0[1-6]|401)",
    inText: false,
    examples: ["IBC101", "IBC306", "IBC401"],
  },
  {
    department: "population-based-medicine",
    pattern: "PBM-(?:10|[1-9])",
    inText: true,
    examples: ["PBM-1", "PBM-10"],
  },
  {
    // M.Sc. Medizinische Strahlenwissenschaften: the handbook's letters and number (BM8, AM3, E2, AS4.1), V for the profile's short form.
    department: "medizinische-strahlenwissenschaften",
    pattern: "MRS-(?:BM(?:3-V|12-V|[1-9][0-9]?)|AM3|E2|AS4\\.1|PM1|BMT13)",
    inText: false,
    examples: ["MRS-BM1", "MRS-BM12-V", "MRS-AM3", "MRS-AS4.1", "MRS-BMT13"],
  },
];
