/**
 * The rules of the M.Sc. Biomedical Technologies over the whole study, next to its catalog (PO 2024, MRPO 2021), with paragraph and
 * page of the Amtliche Bekanntmachungen 2023 Nr. 30 (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO } from "./mathnatSources";
import { BT_BMT_2024 } from "./medSources";

const bt = (ref: string, page = "S. 487") => ({ ...BT_BMT_2024, ref, page });

export const BIOMEDICAL_TECHNOLOGIES_RULES: readonly StudyRules[] = [
  {
    catalogId: "msc-biomedical-technologies-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [bt("§ 13 S. 2")] },
    procedure: "mrpo2021-uni",
    allExamsBy: { studySemester: 8, sources: [bt("§ 11")] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 60 CP, darin beide Specialization Areas vollständig",
        ects: 60,
        sources: [bt("§ 10")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [bt("§ 12"), { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }],
    },
    additional: {
      maxEcts: null,
      wording: "nur Module des Studiengangs, ohne Obergrenze",
      sources: [bt("§ 3 Abs. 3", "S. 484"), { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }],
    },
  },
];
