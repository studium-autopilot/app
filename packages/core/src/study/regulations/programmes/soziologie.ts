/**
 * The rules of the Institut für Soziologie's B.A. parts over the whole study, next to their catalogs: Hauptfach and Nebenfach
 * Soziologie, under the KRPO 2021 from 2023 and under the B.A. Soziologie's own general part of 2018 before. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read
 * 13.12.2026); what no source says is null, never another programme's value.
 */
import { orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const BT_HF = { doc: "BT Hauptfach Soziologie 2023", kind: "ordinance" as const, url: `${AMTLBEK}2023/` };
const BT_NF = { doc: "BT Nebenfach Soziologie 2023", kind: "ordinance" as const, url: `${AMTLBEK}2023/` };
const AT_18 = { doc: "AT B.A. Soziologie 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_18 = { doc: "BT B.A. Soziologie 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const NO_ADDITIONAL = "Zusätzliche CP nur, wo der Besondere Teil sie zulässt; dieser sieht keine vor";
/** One of So-B1's two Klausuren is the Orientierungsprüfung, so the module has no one number of attempts. */
const ORIENTATION_18 = orientationRetake(
  ["SOZ18-So-B1"],
  {
    maxAttempts: 3,
    withinSemesters: [],
    wording:
      "Nur die Klausur zur Einführung in die Soziologie zählt dafür. Du darfst sie einmal wiederholen, im Semester nach der Prüfung, die andere Klausur des Moduls zweimal",
  },
  [
    { ...BT_18, ref: "§ 8 Abs. 1 und 4", page: "S. 291 f." },
    { ...AT_18, ref: "§ 24 Abs. 1", page: "S. 278" },
  ],
);

export const SOZIOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-soziologie-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_HF, ref: "§ 13 S. 2", page: "S. 270" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "CP der Module So-B1, So-B2, So-B3.1, So-B3.2, So-B4.1, So-B4.2, So-B4.3, So-B5.1 und So-B5.2",
        ects: null,
        sources: [{ ...BT_HF, ref: "§ 11", page: "S. 269" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 25 % Abschlussmodul (Bachelorarbeit), 75 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne So-B6 und So-B7",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_HF, ref: "§ 12", page: "S. 269 f." },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "nf-soziologie-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_NF, ref: "§ 8 S. 2", page: "S. 273" }] },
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
        { ...BT_NF, ref: "§ 7", page: "S. 273" },
        { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" },
      ],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...KRPO, ref: "§ 2 Abs. 5 S. 1", page: "S. 92" }] },
  },
  {
    catalogId: "hf-soziologie-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2028-09-30",
      sources: [
        { ...BT_18, ref: "§ 12 S. 2", page: "S. 293" },
        { ...BT_HF, ref: "§ 13 S. 3", page: "S. 270" },
      ],
    },
    procedure: "soz-ba2018",
    orientationRetake: ORIENTATION_18,
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording:
          "Regelmäßige und erfolgreiche Teilnahme an So-B1, So-B2, So-B3.1, So-B3.2, So-B4.1, So-B4.2, So-B4.3, So-B5.1 und So-B5.2",
        ects: null,
        sources: [{ ...BT_18, ref: "§ 9 Abs. 1", page: "S. 292" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachnote: 25 % Prüfungsmodul (So-B8), 75 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne So-B6 und So-B7",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_18, ref: "§ 11 Abs. 1 und 3", page: "S. 292" },
        { ...AT_18, ref: "§ 17 Abs. 2 und 3 S. 2", page: "S. 275" },
      ],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...AT_18, ref: "§ 1 Abs. 6 S. 8", page: "S. 267" }] },
  },
  {
    catalogId: "nf-soziologie-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2028-09-30",
      sources: [
        { ...BT_18, ref: "§ 12 S. 2", page: "S. 293" },
        { ...BT_NF, ref: "§ 8 S. 3", page: "S. 273" },
      ],
    },
    procedure: "soz-ba2018",
    orientationRetake: ORIENTATION_18,
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_18, ref: "§ 11 Abs. 2 und 3", page: "S. 292" },
        { ...AT_18, ref: "§ 17 Abs. 2 und 3 S. 2", page: "S. 275" },
      ],
    },
    additional: { maxEcts: 0, wording: NO_ADDITIONAL, sources: [{ ...AT_18, ref: "§ 1 Abs. 6 S. 8", page: "S. 267" }] },
  },
];
