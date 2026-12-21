/**
 * KRPO 2021, the Kombinationsstudiengänge' general part (AmtlBek 2021 Nr. 4): one Hauptfach and one Nebenfach. The überfachliche
 * berufsfeldorientierte Kompetenzen (21 CP, 24 at 240) are no part of their own: the Hauptfächer's Besondere Teile count them in
 * the Hauptfach's CP ("einschließlich … des Bereichs überfachliche berufsfeldorientierte Kompetenzen") and name modules for them,
 * so the Hauptfach's catalog holds them, outside its Fachnote. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK_2021 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";
const krpo = (ref: string, page: string): RuleSource => ({
  doc: "KRPO 2021",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2021,
});

export const KRPO_2021: Frame = {
  id: "krpo2021",
  name: "KRPO 2021",
  slots: {
    roles: [
      { role: "major", count: 1 },
      // § 3 (1) restricts the Nebenfach only by the Hauptfach's negative list and by its Fachgebiet: one of an older frame
      // (FB Neuphilologie's, Altorientalistik's) combines as well.
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [krpo("§ 1 Abs. 1 S. 2", "S. 91"), krpo("§ 2 Abs. 3", "S. 91"), krpo("§ 3 Abs. 1 S. 1 und 2", "S. 92")],
  },
  // "mindestens 12 CP im Abschlussmodul, welches stets im Hauptfach zu absolvieren ist"; its grade is the Hauptfach's BT's.
  thesis: { roles: ["major"], weight: null, sources: [krpo("§ 2 Abs. 3 S. 3", "S. 91")] },
  // § 35 (2) S. 2 weighs the Fachgesamtnoten "entsprechend den CP für das jeweilige Fach gemäß § 2 Abs. 3", and § 2 (3) S. 3 gives
  // the Nebenfach "stets 60 CP" and the überfachliche Kompetenzen their 21 (24 at 240) apart: "die übrigen CP werden im Hauptfach
  // erworben", 99 against 60 at 180 CP. § 35 (2) S. 1 leaves the überfachliche Kompetenzen ungraded and out of the Gesamtnote. The
  // Besondere Teile's "120 CP einschließlich … überfachliche … Kompetenzen" count the Hauptfach's study load, which § 35 doesn't
  // refer to.
  grade: {
    weights: { major: "ects", minor: "ects" },
    unweighed: {
      role: "major",
      ects: [
        { partEcts: 120, ects: 21 },
        { partEcts: 150, ects: 21 },
        { partEcts: 180, ects: 24 },
      ],
    },
    decimals: 1,
    cut: true,
    wording:
      "Fachgesamtnoten von Hauptfach und Nebenfach nach ihren CP gewichtet, die überfachlichen Kompetenzen unbenotet und nicht mitgezählt (bei 180 CP 99 : 60)",
    sources: [
      krpo("§ 35 Abs. 2 S. 1 und 2", "S. 109"),
      krpo("§ 2 Abs. 3 S. 3", "S. 91"),
      krpo("§ 35 Abs. 2 S. 3", "S. 109"),
      krpo("§ 35 Abs. 3", "S. 109"),
    ],
  },
  combination: { sources: [krpo("§ 3 Abs. 1", "S. 92")] },
};
