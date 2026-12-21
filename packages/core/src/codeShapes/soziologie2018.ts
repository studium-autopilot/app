/** The code forms of the B.A. Soziologie catalogs of PO 2018, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const SOZIOLOGIE_2018_SHAPES: readonly CodeShape[] = [
  {
    // PO 2018's modules whose printed code PO 2023 prints for another module, with SOZ18- before it: one module everywhere.
    department: "soziologie",
    pattern: "SOZ18-So-BN?[0-9](?:\\.[0-9])?",
    inText: true,
    examples: ["SOZ18-So-B1", "SOZ18-So-B4.2"],
  },
];
