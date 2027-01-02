/**
 * The rules of the B.A. Religionswissenschaft as Hauptfach and Nebenfach over the whole study, under KRPO 2021 and the Besondere Teile
 * of 2023 (read 02.01.2027). Every module of both subjects is graded but the überfachliche Kompetenzen, and the thesis counts with its CP.
 */
import type { StudyRules } from "../types";
import { bt } from "./lehramtPart";

const HF = bt("BT B.A. Religionswissenschaft (Hauptfach) 2023", 2023);
const NF = bt("BT B.A. Religionswissenschaft (Nebenfach) 2023", 2023);
const krpo = bt("KRPO 2021", 2021);

export const RELIGIONSWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-religionswissenschaft-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [HF("§ 14 S. 2", "S. 211")] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "90 CP, darunter GRUND-1, GRUND-2 und GRUND-3",
        ects: 90,
        sources: [HF("§ 12", "S. 211")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet, die Bachelorarbeit mit ihren 12 CP",
      decimals: 2,
      cut: true,
      sources: [HF("§ 13", "S. 211"), krpo("§ 19 Abs. 3 S. 3", "S. 101")],
    },
    additional: { maxEcts: 30, sources: [HF("§ 2 Abs. 3", "S. 208")] },
  },
  {
    catalogId: "nf-religionswissenschaft-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [NF("§ 10 S. 2", "S. 215")] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: true,
      sources: [NF("§ 9", "S. 215"), krpo("§ 19 Abs. 3 S. 3", "S. 101")],
    },
    additional: { maxEcts: 30, sources: [NF("§ 2 Abs. 3", "S. 213")] },
  },
];
