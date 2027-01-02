/**
 * The rules of the Zentrum für Islamische Theologie's degrees outside the Lehramt: the B.A. as Hauptfach and Nebenfach under KRPO
 * 2021, and the M.A. for Seelsorge und Soziale Arbeit under its own ordinance of 2018 (read 02.01.2027).
 */
import { ipt2020, iptAt, iptBt } from "../theologySources";
import type { RuleSource, StudyRules } from "../types";
import { bt } from "./lehramtPart";

const HF = bt("BT B.A. Islamische Theologie (Hauptfach) 2023", 2023);
const NF = bt("BT B.A. Islamische Theologie (Nebenfach) 2023", 2023);
const krpo = bt("KRPO 2021", 2021);

const baPo = (source: RuleSource) =>
  ({ name: "PO 2023", from: "WS 2022/23", until: null, sources: [source] }) as const;

export const ISLAMISCHE_THEOLOGIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "hf-islamische-theologie-po2023",
    po: baPo(HF("§ 12 S. 2", "S. 11")),
    procedure: "krpo2021-zith",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "HF 2, HF 3, HF 5, HF 7 bis HF 12, HF 14 und HF 15 bestanden",
        ects: null,
        sources: [HF("§ 10", "S. 10")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Fachgesamtnote: 20 % Bachelorarbeit, 80 % Schnitt der benoteten Module nach CP, ohne HF 13, HF 14 und HF 15",
      decimals: 2,
      cut: true,
      sources: [HF("§ 11", "S. 11"), krpo("§ 19 Abs. 3 S. 3", "S. 101")],
    },
    additional: { maxEcts: 21, sources: [HF("§ 2 Abs. 5", "S. 8")] },
  },
  {
    catalogId: "nf-islamische-theologie-po2023",
    po: baPo(NF("§ 8 S. 2", "S. 15")),
    procedure: "krpo2021-zith",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 1,
      cut: true,
      sources: [NF("§ 7", "S. 15")],
    },
    additional: { maxEcts: 21, sources: [NF("§ 2 Abs. 4", "S. 14")] },
  },
  {
    catalogId: "ma-islamische-praktische-theologie-po2020",
    po: {
      name: "PO 2020",
      from: "SS 2020",
      until: null,
      sources: [ipt2020("Art. 4 S. 2", "S. 179")],
    },
    procedure: "ipt-ma2018",
    allExamsBy: null,
    trackChoice: null,
    thesis: {
      admission: {
        wording: "P 1 bis P 10 bestanden (90 CP)",
        ects: null,
        sources: [iptBt("§ 8", "S. 979")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording: "20 % Masterarbeit, 80 % Schnitt der übrigen benoteten Module nach CP",
      decimals: 2,
      cut: true,
      sources: [iptBt("§ 10", "S. 979"), iptAt("§ 21 Abs. 2, § 14 Abs. 3 S. 2", "S. 971, 967")],
    },
    additional: null,
    further: [
      {
        title: "Sprachnachweise",
        wording: "Arabisch auf Niveau B2 und Englisch auf Niveau B1 schon für die Zulassung zum Studium",
        sources: [iptBt("§ 2 Abs. 4", "S. 977")],
      },
    ],
  },
];
