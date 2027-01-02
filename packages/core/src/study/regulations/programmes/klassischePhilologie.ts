/**
 * The rules of the Philologisches Seminar's B.A. Griechisch and B.A. Latein as Hauptfach and Nebenfach (Besondere Teile of 2020
 * under the Fachbereich Altertums- und Kunstwissenschaften's general part of 2012) and of the B.Ed. Griechisch (2015, amended 2020)
 * over the whole study; Latein's teaching degrees are in `latein.ts`. Each rule with its paragraph and the page of the Amtliche
 * Bekanntmachungen (read 01.01.2027); what no source says is null. A Fachnote's `cut` is null: AT § 29 Abs. 2 S. 2 states the cut
 * for the Bachelor-Note only.
 */
import type { StudyRules } from "../types";
import { bedSubject, bt, inAdvance } from "./lehramtPart";

const AT = bt("AT B.A. Altertums- und Kunstwissenschaften 2012", 2012);
const AT_GRADE = [AT("§ 29 Abs. 2", "S. 1003"), AT("§ 22 Abs. 3 S. 2", "S. 999")];
const BED = bt("BT B.Ed. Griechisch 2015", 2015);
const BED_2020 = bt("BT B.Ed. Griechisch (Änderung 2020)", 2020);

/** The two subjects' ordinances say the same on their own pages. */
const SUBJECTS = [
  { name: "Griechisch", slug: "griechisch", thesis: "GRI-BA-15", from: "S. 92", admission: "S. 91", grade: "S. 92" },
  { name: "Latein", slug: "latein", thesis: "LAT-BA-15", from: "S. 84", admission: "S. 83", grade: "S. 84" },
];

const bachelor = ({ name, slug, thesis, from, admission, grade }: (typeof SUBJECTS)[number]): StudyRules[] => {
  const BT = bt(`BT B.A. ${name} 2020`, 2020);
  const part = {
    po: { name: "PO 2020", from: "WS 2020/21" as const, until: null, sources: [BT("§ 13 S. 2", from)] },
    procedure: "aku-ba2012",
    allExamsBy: null,
    trackChoice: null,
    abroadApplication: null,
    additional: null,
  };
  return [
    {
      ...part,
      catalogId: `hf-${slug}-po2020`,
      thesis: {
        admission: {
          wording:
            "Regelmäßige Teilnahme an den Lehrveranstaltungen des 1. bis 5. Fachsemesters, Latinum, Graecum und Englisch auf B1 bis B2, dazu 15 CP überfachliche berufsfeldorientierte Kompetenzen",
          ects: null,
          sources: [BT("§ 10", admission), AT("§ 23 Nr. 4 und 5", "S. 999")],
        },
        allocation: null,
      },
      grade: {
        wording: `Fachnote: 20 % ${thesis} (Bachelorarbeit), 80 % Schnitt der übrigen benoteten Module nach CP, ohne die überfachlichen Kompetenzen`,
        decimals: 2,
        cut: null,
        sources: [BT("§ 12 Abs. 1", grade), ...AT_GRADE],
      },
    },
    {
      ...part,
      catalogId: `nf-${slug}-po2020`,
      thesis: null,
      grade: {
        wording: "Fachnote: Schnitt der benoteten Prüfungsleistungen nach CP",
        decimals: 2,
        cut: null,
        sources: [BT("§ 12 Abs. 2", grade), ...AT_GRADE],
      },
    },
  ];
};

export const KLASSISCHE_PHILOLOGIE_RULES: readonly StudyRules[] = [
  ...SUBJECTS.flatMap(bachelor),
  bedSubject({
    catalogId: "bed-griechisch-po2015",
    po: { name: "PO 2015", from: "WS 2015/16", until: null, sources: [BED("§ 9 S. 2", "S. 534")] },
    languages: {
      wording:
        "wer Latinum oder Graecum nicht mit dem Reifezeugnis nachweist, bis zu 2 Semester je Sprache später; darüber entscheidet der Allgemeine Prüfungsausschuss",
      ref: "§ 1 Abs. 8 S. 1, 3 und 4",
    },
    admission: {
      wording: "Bei einer Arbeit in Griechisch: GRI-BE-5 und Englisch auf B2",
      sources: [BED("§ 6", "S. 534")],
    },
    grade: {
      wording:
        "Fachnote: Schnitt von GRI-BE-4, GRI-BE-6 und GRI-BE-7 nach CP; die übrigen Module sind unbenotet; ohne die Bachelorarbeit",
      sources: [BED("§ 8", "S. 534")],
    },
    additional: inAdvance(
      24,
      "nur GRI-ME-FD, GRI-ME-1 und GRI-ME-2 des M.Ed. vorab",
      BED_2020("BT § 3 Abs. 3 (neu)", "S. 336"),
    ),
  }),
];
