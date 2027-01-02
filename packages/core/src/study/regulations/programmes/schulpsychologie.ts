/**
 * The rules of the Fachbereich Psychologie's M.Sc. Schulpsychologie under the PO 2021 and its 2024 amendment, which changed
 * module facts and left the rules of the PO 2021 standing. Exams follow the MRPO 2021 with the department's certificate deadline
 * (`-psychologie`). Every rule with its paragraph and page (read 02.01.2027); what no source says is null.
 */
import type { StudyRules } from "../types";
import { handbook, masterGrade, published, thesisFrom } from "./educationSources";

const IM_STUDIUM =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/psychologie/studium/im-studium/";
const BT = published("BT M.Sc. Schulpsychologie 2021", 2021);
const BT_2024 = published("1. Änderung BT M.Sc. Schulpsychologie 2024", 2024);
const HANDBOOK = handbook(
  "Modulhandbuch M.Sc. Schulpsychologie",
  `${IM_STUDIUM}modulhandbuecher-pruefungsordnungen-und-studienplaene/`,
);

/** What both POs share; `abroadPage`: where its handbook names the semester for a stay abroad. */
const shared = (abroadPage: string): Omit<StudyRules, "catalogId" | "po" | "grade"> => ({
  procedure: "mrpo2021-psychologie",
  // "Eine Frist für den Studienabschluss ist derzeit nicht vorgesehen" (§ 13).
  allExamsBy: null,
  trackChoice: null,
  thesis: thesisFrom(30, BT("§ 11", "S. 375")),
  abroadApplication: {
    studySemester: 1,
    months: [2],
    day: 15,
    wording:
      "ERASMUS+: Bewerbung beim Fachbereich bis 15. Februar für das folgende Winter- und Sommersemester; besonders geeignet ist das 3. Fachsemester",
    sources: [
      {
        doc: "Website des Fachbereichs",
        ref: "Infos für Outgoings",
        kind: "website",
        url: `${IM_STUDIUM}auslandssemester/infos-fuer-outgoings/`,
      },
      HANDBOOK("Zeitfenster für Auslandsaufenthalt", abroadPage),
    ],
  },
  additional: { maxEcts: 6, sources: [BT("§ 3 Abs. 3", "S. 372")] },
});

export const SCHULPSYCHOLOGIE_RULES: readonly StudyRules[] = [
  {
    ...shared("PDF-S. 11"),
    catalogId: "msc-schulpsychologie-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [BT_2024("Art. 2 S. 2", "S. 134")] },
    grade: masterGrade("Schnitt aller benoteten Module nach CP gewichtet", BT("§ 14", "S. 375")),
  },
  {
    ...shared("PDF-S. 8"),
    catalogId: "msc-schulpsychologie-po2021",
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: "2028-03-31",
      sources: [BT("§ 15 S. 2", "S. 375 f."), BT_2024("Art. 2 S. 3", "S. 134")],
    },
    // The handbook's table grades Modul 4, the line under it says "unbenotet" (PDF p. 13).
    grade: {
      ...masterGrade(
        "Schnitt aller benoteten Module nach CP gewichtet. Ob Modul 4 benotet ist, sagt das Modulhandbuch widersprüchlich: Eine eingetragene Note zählt mit",
        BT("§ 14", "S. 375"),
      ),
      unconfirmed: true,
    },
  },
];
