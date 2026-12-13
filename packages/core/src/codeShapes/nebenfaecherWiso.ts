/** The code forms of the Nebenfach Erziehungswissenschaft and Ethnologie catalogs, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

export const NEBENFAECHER_WISO_SHAPES: readonly CodeShape[] = [
  {
    // Institut für Erziehungswissenschaft, Nebenfach (PO 2026): its own modules with EWNF- before the BT's bare number (EWNF-1,
    // EWNF-7a); the modules it shares with the B.A. Soziale Arbeit und Weiterbildung keep their SAW- codes.
    department: "erziehungswissenschaft",
    pattern: "EWNF-[1-9][ab]?",
    inText: false,
    examples: ["EWNF-1", "EWNF-7a", "EWNF-8b"],
  },
  {
    // Ethnologie/Social and Cultural Anthropology (B.A. PO 2020): the handbook prints bare codes (EIN, LES-1, ANT-Gr-3, BA-A);
    // the catalogs put ETH- before them (`codePrefix`), as several other programmes print the same short forms.
    department: "ethnologie",
    pattern: "ETH-(?:EIN|KLA|LES-(?:1|2a?)|METH-[12]|ANT-(?:Gr|Ver)-[1-7]|ANT-AKT|Kritik|VOR|MOBI|BA-A|QUALI|KREA)",
    inText: true,
    examples: ["ETH-EIN", "ETH-LES-2a", "ETH-ANT-Gr-3", "ETH-ANT-Ver-7", "ETH-BA-A", "ETH-Kritik"],
  },
];
