/**
 * The B.A. Ur- und Frühgeschichtliche Archäologie und Archäologie des Mittelalters' own general part of 2012 (AmtlBek 2012 Nr. 14,
 * S. 929-949), as the Erste Änderungssatzung (AmtlBek 2020 Nr. 28, S. 789-791) amended it from WS 2021/22: one Hauptfach of 99 CP
 * with the Bachelorarbeit plus 21 CP überfachliche berufsfeldorientierte Kompetenzen, which the Hauptfach's catalog holds, and one
 * Nebenfach of 60 CP, under its own ordinance when another faculty or Fachbereich runs it. With UFG as Hauptfach the Nebenfach
 * comes from the Philosophische, the Wirtschafts- und Sozialwissenschaftliche or the Mathematisch-Naturwissenschaftliche Fakultät,
 * others on application; `accepts` can't name faculties, so every Nebenfach is offered. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const AMTLBEK_2012 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2012/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2012,
});

export const UFG_2012: Frame = oldBaFrame({
  id: "ufg2012",
  name: "AT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
  slotSources: [at("§ 1 Abs. 5 S. 1 und 3", "S. 930"), at("§ 1 Abs. 7", "S. 931"), at("§ 3 Abs. 2", "S. 931")],
  gradeSources: [at("§ 29 Abs. 2 S. 1 und 2", "S. 945"), at("§ 22 Abs. 3 S. 2", "S. 941")],
});
