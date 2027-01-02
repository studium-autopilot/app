/** The code forms of the Lehramt Biologie and the B.Sc. Biologie PO 2012 catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_BIOLOGIE_SHAPES: readonly CodeShape[] = [
  {
    // Fachbereich Biologie, the Lehramt's Fachdidaktik since 2024: Bio-FD1 to Bio-FD3.
    department: "biologie",
    pattern: "Bio-FD[1-3]",
    inText: true,
    examples: ["Bio-FD1", "Bio-FD3"],
  },
  {
    // Fachbereich Biologie, the B.Ed. PO 2015: "Bio" and three digits (Bio101, Bio143).
    department: "biologie",
    pattern: "Bio1[0-9]{2}",
    inText: true,
    examples: ["Bio101", "Bio143"],
  },
  {
    // The B.Sc. Biologie PO 2012's third year: the Schwerpunktmodule Bio3301 to Bio3336, Bio3500, project and thesis.
    department: "biologie",
    pattern: "Bio(?:33[0-3][0-9]|3500|7000|8000)",
    inText: true,
    examples: ["Bio3301", "Bio3336", "Bio3500", "Bio7000", "Bio8000"],
  },
];
