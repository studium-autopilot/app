/**
 * The code forms the M.Sc. Kognitionswissenschaft and the B.Sc. Medizininformatik add to the Fachbereich Informatik's, spread into
 * `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained).
 */
import type { CodeShape } from "../moduleCodeShapes";

export const KOGNITIONSWISSENSCHAFT_MASTER_SHAPES: readonly CodeShape[] = [
  {
    // "MKOG", then P (Pflicht), Q (Quereinstieg) or W (Wahlpflicht) and a number, listed so the six below stay out.
    department: "informatik",
    pattern: "MKOG(?:P[1-6]|Q[23]|W(?:1[0257-9]|2[0-9]|3[01]|[1-8]))",
    inText: true,
    examples: ["MKOGP1", "MKOGQ2", "MKOGW8", "MKOGW10", "MKOGW31"],
  },
  {
    // Printed codes PO 2018 and PO 2022 (or the department's other programmes) give different modules. Not in text: a title printing
    // one names whichever module the student's own catalog has.
    department: "informatik",
    pattern: "MKOG(?:Q1|W(?:9|1[1346]))|KOGM(?:1210|2210)|INFO-4(?:213|367)",
    inText: false,
    examples: ["MKOGQ1", "MKOGW9", "MKOGW16", "KOGM1210", "KOGM2210", "INFO-4213", "INFO-4367"],
  },
  {
    // PO 2018's prefixed forms of those: each names one module in every catalog.
    department: "informatik",
    pattern: "KOGM18-(?:MKOG(?:Q1|W(?:9|1[1346]))|KOGM(?:1210|2210)|INFO-4(?:213|367))",
    inText: true,
    examples: ["KOGM18-MKOGQ1", "KOGM18-MKOGW14", "KOGM18-KOGM2210", "KOGM18-INFO-4367"],
  },
  {
    // B.Sc. Medizininformatik: MDZINFM1310, and the module the Medizinische Fakultät teaches it under its own code.
    department: "informatik",
    pattern: "MDZINFM[0-9]{4}|S06PLQ2",
    inText: true,
    examples: ["MDZINFM1310", "MDZINFM3999", "S06PLQ2"],
  },
];
