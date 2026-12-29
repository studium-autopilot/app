/** The code forms of the Lehramt Islamische Religionslehre catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_ISLAM_SHAPES: readonly CodeShape[] = [
  {
    // Zentrum für Islamische Theologie: the handbooks print B.Ed.-1 to B.Ed.-14 and M.Ed.-1 to M.Ed.-6, which any Lehramt subject
    // could, so the catalogs put ISL- before them. No title prints these.
    department: "zith",
    pattern: "ISL-(?:B\\.Ed\\.-(?:1[0-4]|[1-9])|M\\.Ed\\.-[1-6])",
    inText: false,
    examples: ["ISL-B.Ed.-1", "ISL-B.Ed.-14", "ISL-M.Ed.-6"],
  },
];
