/** The code forms of the Fachbereich Geowissenschaften's catalogs (PO 2021), spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const GEOWISSENSCHAFTEN_SHAPES: readonly CodeShape[] = [
  {
    // The modules the Bachelors share (B 101 Physik) and the Masters' (M 301). A letter and a number are also a room or a road.
    department: "geowissenschaften",
    pattern: "[BM] [0-9]{3}",
    inText: false,
    examples: ["B 101", "B 601", "M 222", "M 324"],
  },
  {
    // Geoökologie, prefixed: the biology and soil electives the handbooks print as bare numbers (4113), and codes that name
    // another module or none elsewhere (B 406 with 3 CP, UR1, ZMBP).
    department: "geowissenschaften",
    pattern: "GOE-(?:[0-9]{4}|B 406|UR[12]|ZMBP)",
    inText: true,
    examples: ["GOE-4113", "GOE-B 406", "GOE-UR1", "GOE-ZMBP"],
  },
  {
    // Umweltnaturwissenschaften, prefixed: B 516 in its two sizes and L 100.
    department: "geowissenschaften",
    pattern: "UNW-(?:B 516-[36]|L 100)",
    inText: true,
    examples: ["UNW-B 516-3", "UNW-B 516-6", "UNW-L 100"],
  },
];
