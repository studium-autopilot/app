/** The code forms of the B.A. English and American Studies and Interdisciplinary American Studies catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const EAS_SHAPES: readonly CodeShape[] = [
  {
    // B.A. English and American Studies: EAS_BA_01 to 13. The Nebenfach prints EAS_BA_06 and 07 for other modules than the
    // Hauptfach, which its catalog prefixes EASNF-; so no EAS_BA_ code is looked for in a title without the student's catalog.
    department: "anglistik",
    pattern: "EAS_BA_(?:0[1-9]|1[0-3])",
    inText: false,
    examples: ["EAS_BA_01", "EAS_BA_13"],
  },
  {
    // The Nebenfach catalog's prefixed EASNF-EAS_BA_06 and 07 name one module everywhere.
    department: "anglistik",
    pattern: "EASNF-EAS_BA_0[67]",
    inText: true,
    examples: ["EASNF-EAS_BA_06", "EASNF-EAS_BA_07"],
  },
  {
    // B.A. Interdisciplinary American Studies, with and without the integrated year abroad: IAS_BA_01 to 15 (there is no 04).
    department: "anglistik",
    pattern: "IAS_BA_(?:0[1-35-9]|1[0-5])",
    inText: true,
    examples: ["IAS_BA_01", "IAS_BA_05", "IAS_BA_15"],
  },
];
