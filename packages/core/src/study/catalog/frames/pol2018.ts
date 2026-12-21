/**
 * The Institut für Politikwissenschaft's own general part for its B.A. Hauptfach and Nebenfach from WS 2018/19 (AmtlBek 2018 Nr. 9
 * S. 349–369, with its Besonderer Teil S. 370–377). Students who began before WS 2019/20 and didn't switch keep it (BT 2018 § 13
 * S. 4), until 30.09.2029 as everyone who began before WS 2024/25 (BT Hauptfach 2024 § 16 S. 3, BT Nebenfach 2024 § 12 S. 3,
 * AmtlBek 2024 Nr. 4 S. 91 and 97). Its combination rules are those of the AT 2019: one Hauptfach of 99 CP with its thesis plus the
 * 21 CP of überfachliche berufsfeldorientierte Kompetenzen, one Nebenfach of 60 CP, the Nebenfächer listed by faculty with others
 * on application (§ 3 Abs. 1 S. 2 Nr. 5), so the minor slot takes the Nebenfächer of any frame. Read 14.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Politikwissenschaft 2018",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2018/`,
});

export const POL_2018: Frame = {
  id: "pol2018",
  name: "AT B.A. Politikwissenschaft 2018",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 350 f."), at("§ 1 Abs. 7", "S. 351"), at("§ 3 Abs. 1 S. 2", "S. 351 f.")],
  },
  // "99 ECTS-Punkte entfallen auf das Hauptfach (davon 12 ECTS-Punkte auf die Bachelorarbeit)"; its grade is inside the
  // Hauptfach's Fachnote by the Besonderer Teil (§ 12 Abs. 1: 25 %).
  thesis: {
    roles: ["major"],
    weight: null,
    sources: [at("§ 1 Abs. 5 S. 3", "S. 350 f."), at("§ 25 Abs. 1 S. 3", "S. 362")],
  },
  grade: {
    weights: { major: 5, minor: 3 },
    decimals: 2,
    cut: true,
    wording:
      "Fachnote des Hauptfachs fünffach, des Nebenfachs dreifach gewichtet; zwei Dezimalstellen, alle weiteren gestrichen",
    sources: [at("§ 29 Abs. 2", "S. 365"), at("§ 22 Abs. 3 S. 2", "S. 361")],
  },
  combination: { sources: [at("§ 3 Abs. 1 S. 4 und 5", "S. 352")] },
};
