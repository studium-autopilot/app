/**
 * The general part of the Fachbereich Altertums- und Kunstwissenschaften for its B.A. subjects (AmtlBek 2012 Nr. 15, S. 987-1007),
 * as the Erste Änderungssatzung (AmtlBek 2020 Nr. 1, S. 10-12) amended it from WS 2020/21 (SS 2021 for Klassische Archäologie):
 * Griechisch, Latein, Kunstgeschichte, Musikwissenschaft and Klassische Archäologie, each as Hauptfach or Nebenfach. One Hauptfach
 * of 99 CP with the Bachelorarbeit plus 21 CP überfachliche berufsfeldorientierte Kompetenzen, which the Hauptfach's catalog holds,
 * and one Nebenfach of 60 CP, which may be any subject studied with 60 CP, under its own ordinance when another faculty or
 * Fachbereich runs it. Read 13.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const AMTLBEK_2012 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2012/";
const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Altertums- und Kunstwissenschaften 2012",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2012,
});

export const AKU_2012: Frame = oldBaFrame({
  id: "aku2012",
  name: "AT B.A. Altertums- und Kunstwissenschaften 2012",
  slotSources: [
    at("§ 1 Abs. 5 S. 1 und 3", "S. 988"),
    at("§ 1 Abs. 7", "S. 989"),
    at("§ 3 Abs. 1 S. 2 und 3", "S. 989"),
  ],
  gradeSources: [at("§ 29 Abs. 2 S. 1 und 2", "S. 1003"), at("§ 22 Abs. 3 S. 2", "S. 999")],
});
