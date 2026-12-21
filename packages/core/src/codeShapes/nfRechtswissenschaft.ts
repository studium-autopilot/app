/** The module codes of the Bachelor-Nebenfach Rechtswissenschaft PO 2020 (`nf-rechtswissenschaft-po2020`). */
import type { CodeShape } from "../moduleCodeShapes";

export const NF_RECHTSWISSENSCHAFT_SHAPES: readonly CodeShape[] = [
  {
    // Bachelor-Nebenfach Rechtswissenschaft (Juristische Fakultät): the Besonderer Teil prints bare A, G, Z1, Z3.1, St4, Ö3.6, so the
    // catalog puts JURNF- before them. No title prints these; a title's printed Z1 or St3.2 finds the student's own module
    // (`catalogModuleInText`), A and G being too short to.
    department: "jura",
    pattern: "JURNF-(?:[AG]|Z(?:[124]|3\\.[1-4])|St(?:[124]|3\\.[1-4])|Ö(?:[124]|3\\.[1-6]))",
    inText: false,
    examples: ["JURNF-A", "JURNF-G", "JURNF-Z1", "JURNF-Z3.4", "JURNF-St3.2", "JURNF-Ö1", "JURNF-Ö3.6"],
  },
];
