/**
 * The rules of the three Masters of the Graduate Training Centre of Neuroscience over the whole study, next to their catalogs:
 * Cellular and Molecular, Computational, and Neural and Behavioural Neuroscience (PO 2023, MRPO 2021). Their Besondere Teile share
 * the wording paragraph for paragraph; the pages and the modules outside the grade differ. Amtliche Bekanntmachungen 2023 Nr. 6
 * (read 02.01.2027).
 */
import type { StudyRules } from "../types";
import { MRPO } from "./mathnatSources";
import { BT_CM_2023, BT_CN_2023, BT_NB_2023 } from "./medSources";

interface Pages {
  additional: string;
  thesis: string;
  deadline: string;
  grade: string;
}

const master = (catalogId: string, bt: typeof BT_CM_2023, pages: Pages, ungraded: string): StudyRules => ({
  catalogId,
  po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...bt, ref: "§ 13 S. 2", page: pages.grade }] },
  procedure: "mrpo2021-uni",
  allExamsBy: { studySemester: 10, sources: [{ ...bt, ref: "§ 11", page: pages.deadline }] },
  trackChoice: null,
  thesis: {
    admission: { wording: "Mindestens 90 CP", ects: 90, sources: [{ ...bt, ref: "§ 10", page: pages.thesis }] },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: `25 % Master's Thesis, 75 % der Schnitt der anderen benoteten Module nach CP gewichtet, ohne ${ungraded}`,
    decimals: 2,
    cut: null,
    sources: [
      { ...bt, ref: "§ 12", page: pages.grade },
      { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
    ],
  },
  additional: {
    maxEcts: 30,
    sources: [
      { ...bt, ref: "§ 3 Abs. 3", page: pages.additional },
      { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
    ],
  },
});

export const NEUROWISSENSCHAFTEN_RULES: readonly StudyRules[] = [
  master(
    "msc-cellular-and-molecular-neuroscience-po2023",
    BT_CM_2023,
    { additional: "S. 81", thesis: "S. 83", deadline: "S. 83", grade: "S. 84" },
    "CM08 und CM09",
  ),
  master(
    "msc-computational-neuroscience-po2023",
    BT_CN_2023,
    { additional: "S. 77", thesis: "S. 78", deadline: "S. 79", grade: "S. 79" },
    "CN09 und CN10",
  ),
  master(
    "msc-neural-and-behavioural-sciences-po2023",
    BT_NB_2023,
    { additional: "S. 71", thesis: "S. 73", deadline: "S. 73", grade: "S. 74" },
    "NB08 und NB09",
  ),
];
