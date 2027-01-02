/**
 * The rules of the Empirische Kulturwissenschaft's B.A. parts over the whole study, next to their catalogs: Hauptfach and Nebenfach
 * under the KRPO 2021, from WS 2025/26, and under the B.A.'s own PO 2018 until 30.09.2028. Each rule with its paragraph and the
 * page of the Amtliche Bekanntmachungen, or of the Institut's Lesefassung where no amendment since 2018 touched the paragraph (read
 * 13. and 14.12.2026); what no source says is null, never another programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_HF = {
  doc: "BT Hauptfach Empirische Kulturwissenschaft 2025",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2025/`,
};
const BT_NF = {
  doc: "BT Nebenfach Empirische Kulturwissenschaft 2025",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2025/`,
};
const NO_ADDITIONAL = "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor";
const PO_18 = {
  doc: "PO B.A. Empirische Kulturwissenschaft 2018 (Lesefassung)",
  kind: "ordinance" as const,
  url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/empirische-kulturwissenschaft/studium/bachelor-hauptfach/studienaufbau-hauptfach-ekw/",
};
const A_18 = { doc: "Fünfte Änderung PO B.A. EKW 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const MHB_HF_18 = { doc: "Modulhandbuch Bachelor Hauptfach EKW, PO 2018", kind: "handbook" as const, url: PO_18.url };

export const EKW_PART_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-empirische-kulturwissenschaft-po2025",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [{ ...BT_HF, ref: "§ 13 S. 2", page: "S. 56" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 51 CP aus den Modulen B 1 bis B 5",
        ects: 51,
        sources: [{ ...BT_HF, ref: "§ 11", page: "S. 55" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Abschlussmodul (Bachelorarbeit), 80 % Schnitt der übrigen benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF, ref: "§ 12", page: "S. 56" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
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
      sources: [
        { ...BT_NF, ref: "§ 8", page: "S. 59" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "hf-empirische-kulturwissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2028-09-30",
      sources: [
        { ...PO_18, ref: "§ 36 Abs. 2, § 37", page: "S. 16" },
        { ...A_18, ref: "Art. 2 Abs. 1", page: "S. 240 f." },
        { ...BT_HF, ref: "§ 13 S. 3", page: "S. 56" },
      ],
      changeBy: {
        date: "2027-09-30",
        to: "PO 2025",
        sources: [{ ...BT_HF, ref: "§ 13 S. 3-7", page: "S. 56" }],
      },
    },
    procedure: "ekw-ba2018",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Zur Bachelorprüfung: die 21 LP überfachlicher, berufsfeldorientierter Kompetenzen; zur Bachelorarbeit die nach der Prüfungsordnung erforderlichen Module",
        ects: null,
        sources: [
          { ...PO_18, ref: "§ 23 Nr. 2", page: "S. 14" },
          { ...MHB_HF_18, ref: "Modul B 13", page: "S. 23" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen Prüfungsleistungen nach LP gewichtet; eine Dezimalstelle, alle weiteren gestrichen",
      decimals: 1,
      cut: true,
      sources: [
        { ...A_18, ref: "Art. 1 (§ 22 Abs. 1, § 25 Abs. 4)", page: "S. 240" },
        { ...PO_18, ref: "§ 9 Abs. 2 und 6", page: "S. 8" },
      ],
    },
    additional: null,
  },
  {
    catalogId: "nf-empirische-kulturwissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2028-09-30",
      sources: [
        { ...PO_18, ref: "§ 36 Abs. 2, § 37", page: "S. 16" },
        { ...A_18, ref: "Art. 2 Abs. 1", page: "S. 240 f." },
        { ...BT_NF, ref: "§ 9 S. 3", page: "S. 59 f." },
      ],
      changeBy: {
        date: "2027-09-30",
        to: "PO 2025",
        sources: [{ ...BT_NF, ref: "§ 9 S. 3-7", page: "S. 59 f." }],
      },
    },
    procedure: "ekw-ba2018",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach LP gewichtet; eine Dezimalstelle, alle weiteren gestrichen",
      decimals: 1,
      cut: true,
      sources: [
        { ...A_18, ref: "Art. 1 (§ 22 Abs. 1, § 25 Abs. 6)", page: "S. 240" },
        { ...PO_18, ref: "§ 9 Abs. 2 und 6", page: "S. 8" },
      ],
    },
    additional: null,
  },
];
