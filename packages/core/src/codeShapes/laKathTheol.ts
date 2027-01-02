/** The code forms of the Lehramt Katholische Theologie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_KATH_THEOL_SHAPES: readonly CodeShape[] = [
  {
    // Katholisch-Theologische Fakultät, printed with a space: LOS 1 (Orientierungsstudium), LHS 5.1 (Hauptstudium), LMS 4 (M.Ed.).
    // Three letters and a digit are too little to tell a module in any title ("LOS 1" of a lottery), so only in the student's own
    // catalog.
    department: "kaththeol",
    pattern: "(?:LOS [1-4]|LHS (?:5\\.[12]|[1-4]|[67])|LMS [1-5])",
    inText: false,
    examples: ["LOS 1", "LHS 5.1", "LHS 7", "LMS 4"],
  },
];
