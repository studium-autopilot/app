/**
 * The rules of the B.Sc. Mathematik (PO 2026, and PO 2020 until 31.03.2032), the M.Sc. Mathematik and the M.Sc. Mathematical
 * Physics (PO 2026, and PO 2019 until 30.09.2030) over the whole study, from their Besondere Teile (read 29.12.2026 and 01.01.2027),
 * each with its paragraph and page; the Lehramt subject's are in `mathematik.ts`. The Masters of 2019 keep an Allgemeiner Teil of
 * their own (`mathmp-msc-at2019`), whose § 35 cuts the Gesamtnote after the second decimal; the 2021 Rahmenordnungen don't say so
 * (`cut` null). None sets an Orientierungsprüfung, and no source dates a thesis topic round or an Erasmus application.
 */
import type { RuleSource, StudyRules } from "../types";
import { BRPO, MRPO } from "./mathnatSources";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const ordinance = (doc: string, page: string): RuleSource => ({ doc, kind: "ordinance", url: `${SATZUNGEN}${page}/` });
const BSC_2020 = ordinance("BT Mathematik B.Sc. 2021", "mathematik-bsc");
const BSC_2026 = ordinance("BT Mathematik B.Sc. 2026", "mathematik-bsc");
const MSC_2019 = ordinance("BT Mathematik M.Sc. 2019", "mathematik-msc");
const MSC_2026 = ordinance("BT Mathematik M.Sc. 2026", "mathematik-msc");
const MMP_2019 = ordinance("BT Mathematical Physics M.Sc. 2019", "mathematical-physics-msc");
const MMP_2026 = ordinance("BT Mathematical Physics M.Sc. 2026", "mathematical-physics-msc");
const AT_MSC_2019 = ordinance("AT Mathematik und Mathematical Physics M.Sc. 2019", "mathematik-msc");

const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";
const CUT_2019 = { ...AT_MSC_2019, ref: "§ 35 Abs. 2 S. 2, § 19 Abs. 3 S. 2", page: "S. 72, 64" };
const UNCUT_2026 = { ...MRPO, ref: "§ 35 Abs. 2 S. 2, § 19 Abs. 3", page: "S. 131, 123" };

function bachelor(
  doc: RuleSource,
  rest: Pick<StudyRules, "catalogId" | "po">,
  pages: { exams: string; thesis: string; grade: string; extra: string },
  basics: string,
): StudyRules {
  return {
    ...rest,
    procedure: "brpo2021-uni",
    allExamsBy: {
      studySemester: 12,
      wording: NO_FAULT,
      sources: [{ ...doc, ref: "§ 12 S. 1 und 2", page: pages.exams }],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: `${basics} und mindestens 50 weitere CP aus den Abschnitten 2 und 3`,
        ects: 86,
        sources: [{ ...doc, ref: "§ 9", page: pages.thesis }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Schnitt aller benoteten Module nach CP gewichtet, ohne den Freien Wahlbereich und die überfachlichen Kompetenzen (Abschnitte 4 und 5)",
      decimals: 2,
      cut: null,
      sources: [
        { ...doc, ref: "§ 11", page: pages.grade },
        { ...BRPO, ref: "§ 35 Abs. 2 S. 2, § 19 Abs. 3", page: "S. 86, 79" },
      ],
    },
    additional: {
      maxEcts: 24,
      wording:
        "Vorleistungen für den Master, auf Antrag ab 150 CP; andere Module nur, wenn der Prüfungsausschuss sie einzeln genehmigt",
      sources: [{ ...doc, ref: "§ 3 Abs. 9 und 10", page: pages.extra }],
    },
  };
}

interface Master extends Pick<StudyRules, "catalogId" | "po" | "trackChoice"> {
  procedure: string;
  /** Pages of §§ 9, 11 and 12, which share one, and of § 3 Abs. 10. */
  page: string;
  extraPage: string;
  admission: { wording: string; ects: number };
  grade: string;
  decimals: { cut: true | null; source: RuleSource };
}

const master = (doc: RuleSource, m: Master): StudyRules => ({
  catalogId: m.catalogId,
  po: m.po,
  procedure: m.procedure,
  allExamsBy: { studySemester: 10, wording: NO_FAULT, sources: [{ ...doc, ref: "§ 12 S. 1 und 2", page: m.page }] },
  trackChoice: m.trackChoice,
  thesis: { admission: { ...m.admission, sources: [{ ...doc, ref: "§ 9", page: m.page }] }, allocation: null },
  abroadApplication: null,
  grade: {
    wording: m.grade,
    decimals: 2,
    cut: m.decimals.cut,
    sources: [{ ...doc, ref: "§ 11", page: m.page }, m.decimals.source],
  },
  additional: {
    maxEcts: null,
    wording: "nur einzelne Module, die der Prüfungsausschuss genehmigt",
    sources: [{ ...doc, ref: "§ 3 Abs. 10 S. 1", page: m.extraPage }],
  },
});

const FOCUS_ADMISSION = {
  wording:
    "Studienschwerpunkt abgeschlossen (21 CP), mindestens 30 CP aus den Abschnitten 2 und 3 und die Einführung in das wissenschaftliche Arbeiten (MAT-40-02)",
  ects: 60,
};
const FOCUS_GRADE = "Schnitt aller benoteten Module nach CP gewichtet, ohne den Freien Wahlbereich (Abschnitt 3)";
const focusChoice = (doc: RuleSource, page: string): StudyRules["trackChoice"] => ({
  studySemester: 1,
  wording: "Studienschwerpunkt vor der Anmeldung zur ersten Prüfung wählen und im Studienplan angeben",
  sources: [{ ...doc, ref: "§ 3 Abs. 4 S. 1", page }],
});
const PHYSICS_ADMISSION = {
  wording:
    "Die drei Grundlagenmodule (27 CP), mindestens 18 CP aus den Abschnitten 2 und 3 und das Scientific Project (MAT-40-41)",
  ects: 54,
};
const PHYSICS_GRADE = "33 % Abschlussmodul, 67 % Schnitt der übrigen benoteten Module nach CP gewichtet";

export const MATHEMATIK_BSC_MSC_RULES: readonly StudyRules[] = [
  bachelor(
    BSC_2026,
    {
      catalogId: "bsc-mathematik-po2026",
      po: {
        name: "PO 2026",
        from: "WS 2026/27",
        until: null,
        sources: [{ ...BSC_2026, ref: "§ 13 S. 2", page: "S. 9" }],
      },
    },
    { exams: "S. 9", thesis: "S. 8 f.", grade: "S. 9", extra: "S. 5 f." },
    "Grundlagen der Mathematik (27 CP), Elemente der Linearen Algebra (9 CP)",
  ),
  bachelor(
    BSC_2020,
    {
      catalogId: "bsc-mathematik-po2020",
      po: {
        name: "PO 2020",
        from: "WS 2020/21",
        until: "2032-03-31",
        sources: [
          { ...BSC_2020, ref: "§ 13 S. 2", page: "S. 192" },
          { ...BSC_2026, ref: "§ 13 S. 3", page: "S. 9" },
        ],
      },
    },
    { exams: "S. 192", thesis: "S. 191", grade: "S. 191", extra: "S. 188 f." },
    "Analysis (18 CP), Lineare Algebra (18 CP)",
  ),
  master(MSC_2026, {
    catalogId: "msc-mathematik-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...MSC_2026, ref: "§ 15 S. 2", page: "S. 289" }],
    },
    procedure: "mrpo2021-uni",
    trackChoice: focusChoice(MSC_2026, "S. 283"),
    page: "S. 287",
    extraPage: "S. 284",
    admission: FOCUS_ADMISSION,
    grade: FOCUS_GRADE,
    decimals: { cut: null, source: UNCUT_2026 },
  }),
  master(MSC_2019, {
    catalogId: "msc-mathematik-po2019",
    po: {
      name: "PO 2019",
      from: "SS 2019",
      until: "2030-09-30",
      sources: [
        { ...MSC_2019, ref: "§ 15 S. 2", page: "S. 84" },
        { ...MSC_2026, ref: "§ 15 S. 3", page: "S. 289" },
      ],
    },
    procedure: "mathmp-msc-at2019",
    trackChoice: focusChoice(MSC_2019, "S. 79"),
    page: "S. 83",
    extraPage: "S. 80",
    admission: FOCUS_ADMISSION,
    grade: FOCUS_GRADE,
    decimals: { cut: true, source: CUT_2019 },
  }),
  master(MMP_2026, {
    catalogId: "msc-mathematical-physics-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...MMP_2026, ref: "§ 14 S. 2", page: "S. 336" }],
    },
    procedure: "mrpo2021-uni",
    trackChoice: null,
    page: "S. 335",
    extraPage: "S. 332",
    admission: PHYSICS_ADMISSION,
    grade: PHYSICS_GRADE,
    decimals: { cut: null, source: UNCUT_2026 },
  }),
  master(MMP_2019, {
    catalogId: "msc-mathematical-physics-po2019",
    po: {
      name: "PO 2019",
      from: "WS 2019/20",
      until: "2030-09-30",
      sources: [
        { ...MMP_2019, ref: "§ 14 S. 2", page: "S. 93" },
        { ...MMP_2026, ref: "§ 14 S. 3", page: "S. 336" },
      ],
    },
    procedure: "mathmp-msc-at2019",
    trackChoice: null,
    page: "S. 92",
    extraPage: "S. 89",
    admission: PHYSICS_ADMISSION,
    grade: PHYSICS_GRADE,
    decimals: { cut: true, source: CUT_2019 },
  }),
];
