/** The code forms of the Japanologie, Sinologie and Politik und Gesellschaft Ostasiens catalogs, with Lehramt Chinesisch, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const OSTASIEN_SHAPES: readonly CodeShape[] = [
  {
    // Japanologie: the B.A.'s JP-BA-01 to 19 (Hauptfach) and 20 to 27 (Nebenfach), the M.A.'s JP-MA-30 to 45.
    department: "japanologie",
    pattern: "JP-(?:BA-(?:0[1-9]|1[0-9]|2[0-7])|MA-(?:3[0-9]|4[0-5]))",
    inText: true,
    examples: ["JP-BA-01", "JP-BA-27", "JP-MA-30", "JP-MA-45"],
  },
  {
    // Sinologie: the three-year B.A. and its Nebenfach print SIN-BA3-1 to 20, the four-year B.A. adds SIN-BA4-1 to 10, the M.A.
    // has SIN-MA-1 to 15; Lehramt Chinesisch has SIN-BE-1 and 2 and SIN-ME-1 to 5.
    department: "sinologie",
    pattern: "SIN-(?:BA3-(?:1[0-9]|20|[1-8])|BA4-(?:10|[1-9])|MA-(?:1[0-5]|[1-9])|BE-[12]|ME-[1-5])",
    inText: true,
    examples: ["SIN-BA3-1", "SIN-BA3-20", "SIN-BA4-10", "SIN-MA-15", "SIN-BE-2", "SIN-ME-5"],
  },
  {
    // SIN-BA3-9 has 6 CP in the B.A. and counts 3 in the B.Ed., whose catalog prefixes it SINBE-: a title's SIN-BA3-9 names
    // whichever the student's own catalog has.
    department: "sinologie",
    pattern: "SIN-BA3-9",
    inText: false,
    examples: ["SIN-BA3-9"],
  },
  {
    department: "sinologie",
    pattern: "SINBE-SIN-BA3-9",
    inText: true,
    examples: ["SINBE-SIN-BA3-9"],
  },
  {
    // M.A. Politik und Gesellschaft Ostasiens: PGO-MA-1 to 12, the two Vertiefungen only as their parts PGO-MA-6.1 to 6.3 and
    // PGO-MA-7.1 to 7.12.
    department: "sinologie",
    pattern: "PGO-MA-(?:6\\.[1-3]|7\\.(?:1[0-2]|[1-9])|1[0-2]|[1-589])",
    inText: true,
    examples: ["PGO-MA-1", "PGO-MA-12", "PGO-MA-6.3", "PGO-MA-7.1", "PGO-MA-7.12"],
  },
];
