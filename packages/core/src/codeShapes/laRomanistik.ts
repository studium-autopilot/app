/** The code forms of the Lehramt Französisch, Italienisch and Spanisch catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const LA_ROMANISTIK_SHAPES: readonly CodeShape[] = [
  {
    // Romanisches Seminar, Lehramt Französisch, Italienisch and Spanisch: the language, the degree and the module, Roman numerals after a
    // space (FRA_BE_L III K, SPA_BE_LKW IIIa, FRA_MED_SK). " K" comes first so "FRA_BE_L III K" isn't read as FRA_BE_L III,
    // and no letter may follow a code, so a title's next word ("FRA_BE_L III Kulturwissenschaft II") isn't read as part of it;
    // nor " K" and a digit, so a malformed "FRA_BE_L III K2" isn't read as the Schwerpunkt FRA_BE_L III.
    department: "romanistik",
    pattern:
      "(?:(?:FRA|ITA|SPA)_BE_(?:FWE|FD|BA|[LS] III K|[LSP] I{1,3}|(?:LKW|SW) (?:I{1,2}|III[ab])|SP I{1,3})|(?:FRA|ITA|SPA)_MED_(?:FD|LK?|SK?|WV|MA))(?![A-Za-zÄÖÜäöüß]| K[0-9])",
    inText: true,
    examples: [
      "FRA_BE_FWE",
      "FRA_BE_L III K",
      "SPA_BE_P II",
      "SPA_BE_LKW IIIa",
      "FRA_BE_SP III",
      "FRA_MED_SK",
      "ITA_BE_L III K",
      "ITA_BE_SW IIIb",
      "SPA_MED_WV",
    ],
  },
];
