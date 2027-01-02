/** The code forms of the Nano-Science catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const NANO_SCIENCE_SHAPES: readonly CodeShape[] = [
  {
    // B.Sc. PO 2025, listed one by one: a bare `NANO[A-Z]+` would take an upper-case "NANOSCIENCE" in a title for a code.
    department: "nano-science",
    pattern: "NANO(?:BI|MBII?|PI{1,3}|QM|PP|CI{1,3}|CP|I{1,3}|MII?|V|NP|OM|SQ|B)",
    inText: true,
    examples: ["NANOBI", "NANOMBII", "NANOPIII", "NANOCP", "NANOIII", "NANOMI", "NANOV", "NANOB", "NANOSQ"],
  },
  {
    // The modules only B.Sc. PO 2018 has, whose handbook prints no codes, and the M.Sc.'s M1 … M10 with the catalogs' prefix.
    department: "nano-science",
    pattern: "NANO18-(?:CII|NII|NIII|ETH|MII?|SQ)|NANO-M(?:10|[1-9])",
    inText: true,
    examples: ["NANO18-CII", "NANO18-NIII", "NANO18-ETH", "NANO18-MI", "NANO18-SQ", "NANO-M1", "NANO-M10"],
  },
  {
    // The M.Sc.'s Focus Modules by department: BWMA (Biologie), CWME (Chemie), PWMD (Physik).
    department: "nano-science",
    pattern: "BWM[A-C]|CWM[A-E]|PWM[A-D]",
    inText: false,
    examples: ["BWMA", "BWMC", "CWME", "PWMD"],
  },
];
