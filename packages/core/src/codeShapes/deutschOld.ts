/** The code forms of the Germanistik PO 2012 and Deutsch mit DaZ 2015 catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const DEUTSCH_OLD_SHAPES: readonly CodeShape[] = [
  {
    // The Deutsches Seminar's older POs, whose printed codes name other modules than PO 2022's: B.A. Germanistik PO 2012 as
    // Hauptfach (GERHF-GER-BA-01) and Nebenfach (GERNF-GER-BA-01, other CP for -07 and -09 to -11), B.Ed. Deutsch mit DaZ 2015
    // (DEUDAZ-DEU-BE-1).
    department: "germanistik",
    pattern: "GER(?:HF|NF)-GER-BA-(?:0[1-9]|1[0-2])|DEUDAZ-DEU-BE-(?:1[01]|[1-9])",
    inText: true,
    examples: ["GERHF-GER-BA-01", "GERHF-GER-BA-12", "GERNF-GER-BA-11", "DEUDAZ-DEU-BE-1", "DEUDAZ-DEU-BE-11"],
  },
];
