/** The code forms of the Lateinamerikastudien, Cultures of the Global South and Romanische Sprachwissenschaft catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const ROMANISTIK_STUDIES_SHAPES: readonly CodeShape[] = [
  {
    // B.A. Lateinamerikastudien: LA_BA_L 1, the language modules for Spanish and Portuguese (LA_BA_P 1s, LA_BA_P 1p), the
    // electives LA_BA_WPa to WPg and the free ones LA_BA_WPA 1 and 2.
    department: "romanistik",
    pattern: "LA_BA_(?:FWE|IP[LSK]W|PS|PRAX|BA|WPA [12]|WP[a-g]|L [1-3]|S [12]|P [1-3][sp])(?![A-Za-zÄÖÜäöüß])",
    inText: true,
    examples: ["LA_BA_FWE", "LA_BA_L 3", "LA_BA_P 1s", "LA_BA_IPKW", "LA_BA_WPg", "LA_BA_WPA 2", "LA_BA_PRAX"],
  },
  {
    // M.A. Cultures of the Global South: CGS_MA-02a, and the Brazilian double degree's CGS_MA-MCPS, -ETC and -STP.
    department: "romanistik",
    pattern: "CGS_MA-(?:0[157]|02[a-c]|03[a-d]|04[ab]|06[a-f]|MCPS|ETC|STP)",
    inText: true,
    examples: ["CGS_MA-01", "CGS_MA-02a", "CGS_MA-06f", "CGS_MA-MCPS"],
  },
  {
    // M.A. Romanische Sprachwissenschaft: RSW_MA_MHS, RSW_MA_SKN a, RSW_MA_EM1.
    department: "romanistik",
    pattern: "RSW_MA_(?:MHS|DSWNS|THS|ANSN|VHS|MPP|SKH|SKN [ab]|EM[1-5]|AB)(?![A-Za-zÄÖÜäöüß])",
    inText: true,
    examples: ["RSW_MA_MHS", "RSW_MA_SKN a", "RSW_MA_EM5", "RSW_MA_AB"],
  },
];
