/** The module codes of the Staatsexamen Rechtswissenschaft (`stex-rechtswissenschaft-po2019`). */
import type { CodeShape } from "../moduleCodeShapes";

const FIELD = "(?:ZR|StR|ÖR)";

export const STAATSEXAMEN_RECHTSWISSENSCHAFT_SHAPES: readonly CodeShape[] = [
  {
    // No document of the Juristische Fakultät prints codes for its proofs, so these are the abbreviations law students write: ÜA and ÜF the
    // Übungen für Anfänger and Fortgeschrittene, OP and ZP the parts of the two early exams, FB a Fallbesprechung, by field.
    department: "jura",
    pattern: `(?:OP|ZP|ÜA|ÜF) ${FIELD}|OP GL|FB ${FIELD} II?|(?:SQ|FS|Sem)-Schein|PSZ|SPB|UP SPB|StP`,
    inText: false,
    examples: ["OP GL", "ZP StR", "ÜA ZR", "ÜF ÖR", "FB ÖR II", "SQ-Schein", "PSZ", "SPB", "UP SPB", "StP"],
  },
  {
    // The lectures of the Studienplan (V), its Grundkurse (GK) and the Examinatorium (Ex), and the Schwerpunkt's, with its
    // Fallbesprechungen (FB), Kolloquien (Koll), Exegesen (Exg) and Seminar (Sem), by the name of their field of law.
    department: "jura",
    pattern: `GK ${FIELD} II?|GK StR BT [12]|FB BesVerwR|WVK ZR|(?:V|Ex|FB|Koll|Exg|Sem) [A-Za-zÄÖÜäöüß]+(?: [IVX]+)?`,
    inText: false,
    examples: [
      "GK ZR I",
      "GK StR BT 2",
      "FB BesVerwR",
      "WVK ZR",
      "V SachenR",
      "V ZPR II",
      "Ex StR I",
      "V SteuerR VIII",
      "Koll KartellR",
    ],
  },
];
