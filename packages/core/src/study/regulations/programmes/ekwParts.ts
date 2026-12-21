/**
 * The rules of the Empirische Kulturwissenschaft's B.A. parts over the whole study, next to their catalogs: Hauptfach and Nebenfach
 * under the KRPO 2021, from WS 2025/26. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read
 * 13.12.2026); what no source says is null, never another programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_HF = { doc: "BT Hauptfach Empirische Kulturwissenschaft 2025", kind: "ordinance" as const, url: `${AMTLBEK}2025/` };
const BT_NF = { doc: "BT Nebenfach Empirische Kulturwissenschaft 2025", kind: "ordinance" as const, url: `${AMTLBEK}2025/` };
const NO_ADDITIONAL = "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor";

export const EKW_PART_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-empirische-kulturwissenschaft-po2025",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [{ ...BT_HF, ref: "§ 13 S. 2", page: "S. 56" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 51 CP aus den Modulen B 1 bis B 5", ects: 51, sources: [{ ...BT_HF, ref: "§ 11", page: "S. 55" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: 20 % Abschlussmodul (Bachelorarbeit), 80 % Schnitt der übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_HF, ref: "§ 12", page: "S. 56" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "nf-empirische-kulturwissenschaft-po2025",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [{ ...BT_NF, ref: "§ 9 S. 2", page: "S. 59" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_NF, ref: "§ 8", page: "S. 59" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
];
