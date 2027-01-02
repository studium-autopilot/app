/** The code forms of the B.Sc. Sportwissenschaft catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const SPORT_BACHELOR_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Sportwissenschaft, B.Sc. PO 2026: the ordinance numbers the modules 1 to 13, 11 and 12 per Profil ("11_Ges 1",
    // "12_Med 4"), without a code, so the catalogs write SPW-BS- before the number, as the Lehramt's SPW-BE-. No title prints these.
    department: "sportwissenschaft",
    pattern: "SPW-BS-(?:[1-7]|13|11_(?:Ges|SM|MK|Coa) [1-5]|12_(?:Med|Coa) [1-4]|12_MeWi 4)",
    inText: false,
    examples: ["SPW-BS-5", "SPW-BS-13", "SPW-BS-11_Ges 1", "SPW-BS-12_Coa 3", "SPW-BS-12_MeWi 4"],
  },
  {
    // The same of the PO 2018, whose numbers name other modules.
    department: "sportwissenschaft",
    pattern: "SPW-BS18-(?:[1-9]|1[034]|11_(?:Ges|SM|MK) [1-4]|12_Med [2-4]|12_WiWi 3|12_MeWi [45])",
    inText: false,
    examples: ["SPW-BS18-9", "SPW-BS18-14", "SPW-BS18-11_SM 4", "SPW-BS18-12_WiWi 3", "SPW-BS18-12_MeWi 5"],
  },
];
