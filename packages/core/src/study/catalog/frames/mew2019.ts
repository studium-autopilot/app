/**
 * The B.A. Medienwissenschaft's own general part of 2019 (AmtlBek 2019 Nr. 1, S. 4-24), which its students who began before WS
 * 2026/27 keep until 30.09.2033: one Hauptfach of 99 CP with the Bachelorarbeit plus 21 CP überfachliche berufsfeldorientierte
 * Kompetenzen, which the Hauptfach's catalog holds, and one Nebenfach of 60 CP, which may be any subject studied with 60 CP, under
 * its own ordinance when another faculty or Fachbereich runs it, so the minor slot takes the Nebenfächer of any frame. Read
 * 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK_2019 = "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2019/";
const at = (ref: string, page: string): RuleSource => ({ doc: "AT B.A. Medienwissenschaft 2019", ref, page, kind: "ordinance", url: AMTLBEK_2019 });

export const MEW_2019: Frame = {
  id: "mew2019",
  name: "AT B.A. Medienwissenschaft 2019",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 5"), at("§ 1 Abs. 7", "S. 6"), at("§ 3 Abs. 2 S. 1", "S. 6")],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 12 ECTS-Punkte auf die Bachelorarbeit)"; its grade is inside the
  // Hauptfach's Fachnote by the Besonderer Teil (§ 12 Abs. 1: 20 %).
  thesis: { roles: ["major"], weight: null, sources: [at("§ 1 Abs. 5 S. 3", "S. 5")] },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording: "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    sources: [at("§ 29 Abs. 2 S. 1 und 2", "S. 20"), at("§ 22 Abs. 3 S. 2", "S. 16")],
  },
  combination: { sources: [at("§ 3 Abs. 2 und 3", "S. 6")] },
};
