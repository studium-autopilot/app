/**
 * The rules of the Institut für Politikwissenschaft's older parts of a degree, which students who began before WS 2024/25 keep until
 * 30.09.2029: Hauptfach and Nebenfach of the B.A. PO 2019 under the Institut's own general part (AmtlBek 10/2019). Each rule with
 * its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source says is null, never another
 * programme's value.
 */
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const AT_BA = { doc: "AT B.A. Politikwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const BT_BA = { doc: "BT B.A. Politikwissenschaft 2019", kind: "ordinance" as const, url: `${AMTLBEK}2019/` };
const BT_HF_2024 = { doc: "BT Hauptfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_NF_2024 = { doc: "BT Nebenfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };

const BA_FROM = { ...AT_BA, ref: "§ 37 S. 2", page: "S. 302" };
const BA_GRADE_RULE = { ...AT_BA, ref: "§ 29 Abs. 2 S. 2, § 22 Abs. 3 S. 2", page: "S. 298, 294" };

export const POLITIKWISSENSCHAFT_ALT_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-politikwissenschaft-po2019",
    po: { name: "PO 2019", from: "WS 2019/20", until: "2029-09-30", sources: [BA_FROM, { ...BT_HF_2024, ref: "§ 16 S. 3", page: "S. 91" }] },
    procedure: "pol-ba2019",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Orientierungs- und Zwischenprüfung bestanden und die Lehrveranstaltungen des fünften Semesters erfolgreich besucht",
        ects: null,
        sources: [{ ...AT_BA, ref: "§ 23", page: "S. 294" }, { ...BT_BA, ref: "§ 10 Abs. 1", page: "S. 309" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: 25 % Bachelorarbeit, 75 % Schnitt der übrigen benoteten Module nach CP gewichtet, ohne die Schlüsselqualifikationen",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA, ref: "§ 12 Abs. 1", page: "S. 309" }, BA_GRADE_RULE],
    },
    additional: null,
  },
  {
    catalogId: "nf-politikwissenschaft-po2019",
    po: { name: "PO 2019", from: "WS 2019/20", until: "2029-09-30", sources: [BA_FROM, { ...BT_NF_2024, ref: "§ 12 S. 3", page: "S. 97" }] },
    procedure: "pol-ba2019",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [{ ...BT_BA, ref: "§ 12 Abs. 2", page: "S. 309" }, BA_GRADE_RULE],
    },
    additional: null,
  },
];
