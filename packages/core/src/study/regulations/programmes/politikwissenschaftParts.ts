/**
 * The rules of the Institut für Politikwissenschaft's parts of a degree over the whole study, next to their catalogs: Hauptfach and
 * Nebenfach under the KRPO 2021, the Lehramt subject in the B.Ed. (AT 2015) and the M.Ed. (AT 2018), each in the version in force
 * from WS 2024/25. Each rule with its paragraph and the page of the Amtliche Bekanntmachungen (read 13.12.2026); what no source
 * says is null, never another programme's value.
 */
import { atBed, atMed } from "../lehramtSources";
import type { StudyRules } from "../types";

const AMTLBEK = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };
const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_HF = { doc: "BT Hauptfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_NF = { doc: "BT Nebenfach Politikwissenschaft 2024", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_BED = { doc: "BT II 20 B.Ed. Politikwissenschaft 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_BED_2020 = { doc: "BT II 20 B.Ed. Politikwissenschaft (Änderung 2020)", kind: "ordinance" as const, url: `${AMTLBEK}2020/` };
const BT_BED_2024 = { doc: "BT II 20 B.Ed. Politikwissenschaft (Änderung 2024)", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };
const BT_MED = { doc: "BT II 20 M.Ed. Politikwissenschaft 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };
const BT_MED_2024 = { doc: "BT II 20 M.Ed. Politikwissenschaft (Änderung 2024)", kind: "ordinance" as const, url: `${AMTLBEK}2024/` };

const BA_GRADE = { decimals: 2, cut: null } as const;

export const POLITIKWISSENSCHAFT_PART_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-politikwissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_HF, ref: "§ 16 S. 2", page: "S. 91" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Mindestens 63 CP aus den Modulen M1 bis M8 und ein Modul mit 9 CP aus M10 bis M16",
        ects: null,
        sources: [{ ...BT_HF, ref: "§ 13", page: "S. 90" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: 20 % Abschlussmodul (Bachelorarbeit), 80 % Schnitt der übrigen benoteten Module nach CP gewichtet",
      ...BA_GRADE,
      sources: [{ ...BT_HF, ref: "§ 15", page: "S. 91" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den Modulen des Hauptfachs",
      sources: [{ ...BT_HF, ref: "§ 3 Abs. 3", page: "S. 87" }, { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" }],
    },
  },
  {
    catalogId: "nf-politikwissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_NF, ref: "§ 12 S. 2", page: "S. 97" }] },
    procedure: "krpo2021-uni",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach CP gewichtet",
      ...BA_GRADE,
      sources: [{ ...BT_NF, ref: "§ 11", page: "S. 97" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }],
    },
    additional: {
      maxEcts: 30,
      wording: "nur aus den Modulen des Nebenfachs",
      sources: [{ ...BT_NF, ref: "§ 3 Abs. 3", page: "S. 94" }, { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" }],
    },
  },
  {
    catalogId: "bed-politikwissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_BED_2024, ref: "Art. 3 S. 2", page: "S. 99" }] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Bei einer Arbeit in Politikwissenschaft: die CP der Module M1 bis M8", ects: null, sources: [{ ...BT_BED, ref: "§ 6", page: "S. 380" }, atBed("§ 15 Nr. 3")] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module M2, M3, M4, M5, M7 und M8 nach CP gewichtet; M1, M6 und M18 zählen nicht",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_BED_2024, ref: "Art. 2 (§ 8 neu)", page: "S. 98" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }],
    },
    additional: {
      maxEcts: 36,
      wording: "nur die M.Ed.-Module 1 bis 4 vorab (Vorleistungen Masterstudium)",
      sources: [{ ...BT_BED_2020, ref: "Art. 1 (§ 3 Abs. 3 neu)", page: "S. 356" }],
    },
  },
  {
    catalogId: "med-politikwissenschaft-po2024",
    po: { name: "PO 2024", from: "WS 2024/25", until: null, sources: [{ ...BT_MED_2024, ref: "Art. 4 S. 2", page: "S. 124" }] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: {
        wording: "Der Besondere Teil setzt keine eigenen Voraussetzungen (§ 15 Nr. 5 des Allgemeinen Teils); es gelten die übrigen des § 15, darunter das Schulpraxissemester (Nr. 4)",
        ects: null,
        sources: [{ ...BT_MED, ref: "§ 6", page: "S. 933" }, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "Fachnote: Schnitt der benoteten Module nach CP gewichtet, ohne die Masterarbeit",
      decimals: 1,
      cut: true,
      sources: [{ ...BT_MED, ref: "§ 7", page: "S. 933" }, { ...AT_MED, ref: "§ 21 Abs. 2", page: "S. 817" }],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "§ 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
];
