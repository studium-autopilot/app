/** The code forms of the Koreanistik catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const KOREANISTIK_SHAPES: readonly CodeShape[] = [
  {
    // Abteilung für Koreanistik, B.A.: "KOR-BA-" and two digits, 01 to 12 for the Hauptfach, 13 to 20 for the Nebenfach
    // (KOR-BA-01, KOR-BA-20).
    department: "koreanistik",
    pattern: "KOR-BA-(?:0[1-9]|1[0-9]|20)",
    inText: true,
    examples: ["KOR-BA-01", "KOR-BA-12", "KOR-BA-20"],
  },
];
