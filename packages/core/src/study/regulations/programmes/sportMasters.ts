/**
 * The rules of the M.Sc. Sportmanagement and the M.Sc. Sportwissenschaft over the whole study, each in the PO 2026 under the MRPO
 * 2021 and in the PO 2018 under its own general part, which its students keep until 31.03.2029. The two programmes' ordinances are
 * one text with other modules and pages. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read
 * 02.01.2027); what no source says is null.
 */
import type { ImportedExams, RuleSource, StudyRules } from "../types";
import { MRPO_ADDITIONAL, MRPO_GRADE } from "./philSources";
import { NO_FAULT, SPORT_ERASMUS } from "./sportwissenschaftBachelor";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });

/** The same rule in the PO 2018 and the PO 2026 of one programme: where it stands. */
interface Programme {
  slug: string;
  name: string;
  admission: string;
  pages2018: { po: string; exams: string; thesis: string; grade: string; total: string };
  pages2026: { po: string; until: string; exams: string; thesis: string; grade: string; additional: string };
  paragraphs2026: { po: string; exams: string; thesis: string; grade: string };
  importedExams?: ImportedExams;
}

const GRADE = "25 % Masterarbeit, 75 % Schnitt aller übrigen Module nach CP gewichtet";

function rulesOf(programme: Programme): readonly StudyRules[] {
  const { slug, name, admission, pages2018, pages2026, paragraphs2026 } = programme;
  const at = ordinance(`AT M.Sc. ${name} 2018`, 2018);
  const bt2018 = ordinance(`BT M.Sc. ${name} 2018`, 2018);
  const bt2026 = ordinance(`BT M.Sc. ${name} 2026`, 2026);
  const thesis = (sources: readonly RuleSource[]): StudyRules["thesis"] => ({
    admission: { wording: admission, ects: 24, sources },
    allocation: null,
  });
  return [
    {
      catalogId: `msc-${slug}-po2026`,
      po: {
        name: "PO 2026",
        from: "WS 2026/27",
        until: null,
        sources: [{ ...bt2026, ref: `${paragraphs2026.po} S. 2`, page: pages2026.po }],
      },
      procedure: "mrpo2021-uni",
      allExamsBy: {
        studySemester: 8,
        wording: NO_FAULT,
        sources: [{ ...bt2026, ref: paragraphs2026.exams, page: pages2026.exams }],
      },
      trackChoice: null,
      thesis: thesis([{ ...bt2026, ref: paragraphs2026.thesis, page: pages2026.thesis }]),
      abroadApplication: SPORT_ERASMUS,
      grade: {
        wording: GRADE,
        decimals: 2,
        cut: null,
        sources: [{ ...bt2026, ref: paragraphs2026.grade, page: pages2026.grade }, MRPO_GRADE],
      },
      additional: {
        maxEcts: 30,
        wording: "nur Module des Studiengangs",
        sources: [{ ...bt2026, ref: "§ 3 Abs. 3", page: pages2026.additional }, MRPO_ADDITIONAL],
      },
    },
    {
      catalogId: `msc-${slug}-po2018`,
      po: {
        name: "PO 2018",
        from: "WS 2018/19",
        until: "2029-03-31",
        sources: [
          { ...at, ref: "§ 29 S. 2", page: pages2018.po },
          { ...bt2026, ref: `${paragraphs2026.po} S. 3 bis 5`, page: pages2026.until },
        ],
      },
      procedure: `${slug}-msc2018`,
      ...(programme.importedExams ? { importedExams: programme.importedExams } : {}),
      allExamsBy: { studySemester: 8, wording: NO_FAULT, sources: [{ ...at, ref: "§ 8a", page: pages2018.exams }] },
      trackChoice: null,
      thesis: thesis([{ ...bt2018, ref: "§ 8", page: pages2018.thesis }]),
      abroadApplication: SPORT_ERASMUS,
      grade: {
        wording: GRADE,
        decimals: 2,
        cut: true,
        sources: [
          { ...bt2018, ref: "§ 10", page: pages2018.grade },
          { ...at, ref: "§ 21 Abs. 2 S. 2", page: pages2018.total },
        ],
      },
      additional: null,
    },
  ];
}

export const SPORT_MASTER_RULES: readonly StudyRules[] = [
  ...rulesOf({
    slug: "sportmanagement",
    name: "Sportmanagement",
    admission: "Module 1 (SPW-MS-1) und 8 (SPW-MSM-8) bestanden",
    pages2018: { po: "S. 680", exams: "S. 668", thesis: "S. 684", grade: "S. 684", total: "S. 676" },
    pages2026: {
      po: "S. 40",
      until: "S. 40",
      exams: "S. 39",
      thesis: "S. 39",
      grade: "S. 40",
      additional: "S. 36",
    },
    paragraphs2026: { po: "§ 15", exams: "§ 13", thesis: "§ 12", grade: "§ 14" },
    // The electives are Wirtschaftswissenschaft's own modules, its Bachelor's under the BRPO 2021 and its Master's under the MRPO
    // 2021: one day before a written and the sixth before an oral exam in both.
    importedExams: {
      modules: [
        "B321",
        "B330A",
        "B380",
        "B403",
        "B421",
        "B425",
        "B430A",
        "B432A",
        "B451A",
        "B452",
        "E432",
        "E450A",
        "J200",
      ],
      procedure: "mrpo2021-uni",
      sources: [{ ...ordinance("AT M.Sc. Sportmanagement 2018", 2018), ref: "§ 25 Abs. 5", page: "S. 678" }],
    },
  }),
  ...rulesOf({
    slug: "sportwissenschaft",
    name: "Sportwissenschaft",
    admission: "Modul 1 (SPW-MS-1) und Modul 7 oder 8 (SPW-MSW-7, SPW-MSW-8) bestanden",
    pages2018: { po: "S. 657", exams: "S. 645", thesis: "S. 661", grade: "S. 661", total: "S. 653" },
    pages2026: {
      po: "S. 56",
      until: "S. 56",
      exams: "S. 56",
      thesis: "S. 56",
      grade: "S. 56",
      additional: "S. 53",
    },
    paragraphs2026: { po: "§ 14", exams: "§ 12", thesis: "§ 11", grade: "§ 13" },
  }),
];
