/**
 * The Fachbereich Geschichtswissenschaft's own general part for its B.A. of 2012 (AmtlBek 2012 Nr. 13, S. 541–560), under which
 * the BT of 2012 as amended 2018 keeps its students until the KRPO BTs of 2024 take over (31.03.2029): one Hauptfach of 99 CP
 * with the Bachelorarbeit plus the 21 CP of überfachliche Kompetenzen, one Nebenfach of 60 CP. With Geschichtswissenschaft as
 * Hauptfach the Nebenfach may be any of the Philosophische or the Wirtschafts- und Sozialwissenschaftliche Fakultät (others on
 * application), under its own ordinance, so the minor slot takes a Nebenfach of any frame. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Geschichtswissenschaft 2012",
  ref,
  page,
  kind: "ordinance",
  url: ORDINANCES,
});

export const GESCHICHTE_2012: Frame = oldBaFrame({
  id: "geschichte2012",
  name: "AT B.A. Geschichtswissenschaft 2012",
  // § 3 (1) S. 3 limits the Nebenfach to those of the two faculties (others on application); `accepts` can't name faculties,
  // so every Nebenfach of any frame is offered (gap `nebenfachFaculty` in the Hauptfach's catalog).
  slotSources: [
    at("§ 1 Abs. 5 S. 1 und 3", "S. 542"),
    at("§ 1 Abs. 7", "S. 543"),
    at("§ 3 Abs. 1 S. 2 bis 4", "S. 543"),
  ],
  gradeSources: [at("§ 29 Abs. 2 S. 1", "S. 556"), at("§ 29 Abs. 2 S. 2", "S. 557"), at("§ 22 Abs. 3 S. 2", "S. 552")],
});
