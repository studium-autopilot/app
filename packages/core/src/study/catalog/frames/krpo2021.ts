/**
 * KRPO 2021, the Kombinationsstudiengänge' general part (AmtlBek 2021 Nr. 4): one Hauptfach, one Nebenfach and the überfachliche
 * berufsfeldorientierte Kompetenzen (Studium Professionale). Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK_2021 = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";
const krpo = (ref: string, page: string): RuleSource => ({ doc: "KRPO 2021", ref, page, kind: "ordinance", url: AMTLBEK_2021 });

export const KRPO_2021: Frame = {
  id: "krpo2021",
  name: "KRPO 2021",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1 },
      { role: "keySkills", count: 1 },
    ],
    sources: [krpo("§ 1 Abs. 1 S. 2", "S. 91"), krpo("§ 1 Abs. 3", "S. 91"), krpo("§ 2 Abs. 3", "S. 91")],
  },
  // "mindestens 12 CP im Abschlussmodul, welches stets im Hauptfach zu absolvieren ist"; its grade is the Hauptfach's BT's.
  thesis: { roles: ["major"], weight: null, sources: [krpo("§ 2 Abs. 3 S. 3", "S. 91")] },
  grade: {
    weights: { major: "ects", minor: "ects" },
    decimals: 1,
    cut: true,
    wording: "Fachgesamtnoten von Hauptfach und Nebenfach nach ihren CP gewichtet; die überfachlichen Kompetenzen sind unbenotet",
    sources: [krpo("§ 35 Abs. 2 S. 1 und 2", "S. 109"), krpo("§ 35 Abs. 2 S. 3", "S. 109"), krpo("§ 35 Abs. 3", "S. 109")],
  },
  combination: { sources: [krpo("§ 3 Abs. 1", "S. 92")] },
};
