/** The code forms of the Germanistik and Deutsch catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const DEUTSCH_SHAPES: readonly CodeShape[] = [
  {
    // The Deutsches Seminar's B.A. Germanistik (GER-BA-01 to GER-BA-16) and Deutsch in the Lehramt (DEU-BE-1 to DEU-BE-11 in the
    // B.Ed., DEU-ME-1 to DEU-ME-4 in the M.Ed.); the Lehramt handbooks print the numbers without a leading zero. The B.Ed.'s and
    // the B.A.'s older POs (2015, 2012), which students still finish under, print GER-BA-01 to -12 and DEU-BE-1 to -11 for other
    // modules, so neither is distinctive: a title's code counts only where the student's own catalog has it.
    department: "germanistik",
    pattern: "GER-BA-(?:0[1-9]|1[0-6])|DEU-BE-(?:1[01]|[1-9])",
    inText: false,
    examples: ["GER-BA-01", "GER-BA-16", "DEU-BE-1", "DEU-BE-11"],
  },
  {
    // The M.Ed.'s DEU-ME-1 to DEU-ME-4; the expired 2018 BT printed the same codes.
    department: "germanistik",
    pattern: "DEU-ME-[1-4]",
    inText: true,
    examples: ["DEU-ME-1", "DEU-ME-4"],
  },
];
