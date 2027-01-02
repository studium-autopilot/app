/** The code forms of the Masters of the Institut für Erziehungswissenschaft, the Hector-Institut's programmes and the M.Sc. Schulpsychologie, spread into `CODE_SHAPES` (`moduleCodeShapes.ts`, where each field is explained). */
import type { CodeShape } from "../moduleCodeShapes";

// Ordinances and handbooks print bare numbers ("Modul 5a", "9.1", "M4"), so the catalogs put the programme before them, and the year
// of an older PO whose numbers are other modules (SFSE12-7 isn't SFSE-7). No title prints these.
export const EDUCATION_SCIENCES_SHAPES: readonly CodeShape[] = [
  {
    // KPG- (Bildung und Erziehung: Kultur – Politik – Gesellschaft), EBWB- (Erwachsenenbildung/Weiterbildung), FESA- (Forschung und
    // Entwicklung in der Sozialpädagogik/Sozialen Arbeit), SFSE- (Schulforschung und Schulentwicklung).
    department: "erziehungswissenschaft",
    pattern: "(?:KPG(?:17)?|EBWB(?:12)?|FESA(?:22)?|SFSE(?:12)?)-(?:10|[1-9](?:\\.[12]|[ab])?)",
    inText: false,
    examples: ["KPG-8", "KPG17-1", "EBWB-10", "EBWB12-9", "FESA-9.1", "FESA22-5.2", "SFSE-6a", "SFSE12-10"],
  },
  {
    // BEBPP- and MEBPP- (B.Sc. and M.Sc. Empirische Bildungsforschung und Pädagogische Psychologie), SML- (Schulmanagement und
    // Leadership).
    department: "hector-institut",
    pattern: "(?:BEBPP(?:19)?-[1-9][0-9]?|MEBPP(?:22)?-(?:0[1-9]|1[01])(?:-[AB])?|SML(?:21)?-[1-9][ab]?)",
    inText: false,
    examples: ["BEBPP-19", "BEBPP19-9", "MEBPP-07-A", "MEBPP22-11", "SML-9", "SML21-6b"],
  },
  {
    department: "psychologie",
    pattern: "SPSY(?:21)?-M(?:1[01]|[1-9])",
    inText: false,
    examples: ["SPSY-M1", "SPSY21-M11"],
  },
];
