/** The code forms of the B.A. Französisch, Italienisch and Spanisch catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ROMANISTIK_BACHELOR_SHAPES: readonly CodeShape[] = [
  {
    // Romanisches Seminar, Hauptfach and Nebenfach: the language, the degree and the module, Roman numerals after a space. PO 2022
    // has FWE, L/S/P, TCP and the Vertiefungstutorien VT_L and VT_S; PO 2016 has LKW/SW/SP and one VT. No letter may follow a code,
    // so a title's next word isn't read as part of it.
    department: "romanistik",
    pattern: "(?:FRA|ITA|SPA)_BA_(?:FWE|TCP|VT(?:_[LS])?|(?:[LSP]|LKW|SW|SP) I{1,3})(?![A-Za-zÄÖÜäöüß_])",
    inText: true,
    examples: [
      "FRA_BA_FWE",
      "FRA_BA_L I",
      "ITA_BA_P III",
      "SPA_BA_VT_L",
      "SPA_BA_VT",
      "FRA_BA_LKW II",
      "ITA_BA_SP III",
    ],
  },
  {
    // The Praxismodul and the thesis: both POs print these codes, for modules of another size, so a title's code counts only
    // where the student's own catalog has it.
    department: "romanistik",
    pattern: "(?:FRA|ITA|SPA)_BA_(?:PS|BA)",
    inText: false,
    examples: ["FRA_BA_PS", "SPA_BA_BA"],
  },
  {
    // PO 2016's catalogs write the two with ROM16-.
    department: "romanistik",
    pattern: "ROM16-(?:FRA|ITA|SPA)_BA_(?:PS|BA)",
    inText: true,
    examples: ["ROM16-FRA_BA_PS", "ROM16-SPA_BA_BA"],
  },
];
