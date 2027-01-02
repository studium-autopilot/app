/**
 * The B.A. Katholische Theologie's own general part (AmtlBek 2015 Nr. 16, S. 602-624): one Hauptfach of 99 CP with the Bachelorarbeit
 * plus 21 CP überfachliche Kompetenzen, which the Hauptfach's catalog holds, and any Nebenfach of 60 CP. Read 02.01.2027.
 */
import { kathBa, kathBaAt } from "../../regulations/theologySources";
import type { Frame } from "./types";

export const KATHTHEOL_2015: Frame = {
  id: "kaththeol2015",
  name: "AT B.A. Katholische Theologie 2015",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    sources: [kathBaAt("§ 1 Abs. 7", "S. 605"), kathBaAt("§ 4 Abs. 1 S. 2", "S. 606")],
  },
  // § 27 (2): the average of both subjects' grades and the thesis, "wobei die Note im Hauptfach zweifach und die Note im Nebenfach
  // einfach gewichtet wird". It gives the thesis no factor, read here as once: unconfirmed. The thesis is a quarter of the
  // Hauptfach's grade too (BT § 10), so of four shares the Hauptfach's exams hold 2 × 75 %, the thesis 2 × 25 % + 1, the Nebenfach 1:
  // 3 : 3 : 2.
  thesis: { roles: ["major"], weight: 3 },
  grade: {
    weights: { major: 3, minor: 2 },
    decimals: 1,
    cut: true,
    wording:
      "Abschlussnote im Hauptfach doppelt, im Nebenfach einfach, dazu die Bachelorarbeit, für die die Ordnung kein Gewicht nennt: hier einfach gezählt, zusammen mit ihren 25 % im Hauptfach 3/8, die Prüfungen des Hauptfachs 3/8, das Nebenfach 2/8",
    unconfirmed: true,
    sources: [
      kathBaAt("§ 27 Abs. 2", "S. 620"),
      kathBa("§ 10 Abs. 1 S. 4", "S. 630"),
      kathBaAt("§ 20 Abs. 2", "S. 616"),
    ],
  },
};
