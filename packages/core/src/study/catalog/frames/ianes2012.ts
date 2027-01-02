/**
 * The general part of the Institut für die Kulturen des Alten Orients for its three-year B.A. programmes (AmtlBek 2012 Nr. 13
 * S. 583 ff., amended AmtlBek 2020 Nr. 1 S. 16 ff.): one Hauptfach of 99 CP with its thesis plus the 21 CP of überfachliche
 * berufsfeldorientierte Kompetenzen, and one Nebenfach of 60 CP. Ägyptologie and Vorderasiatische Archäologie are Hauptfach or
 * Nebenfach; any other subject that can be studied with 60 CP may be the Nebenfach (§ 3 Abs. 1 S. 3). Read 02.01.2027.
 */
import type { RuleSource } from "../../regulations/types";
import { oldBaFrame } from "./oldBa";
import type { Frame } from "./types";

const at = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Ägyptologie, Altorientalische Philologie, Vorderasiatische und Palästina-Archäologie 2012",
  ref,
  page,
  kind: "ordinance",
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2012/",
});

export const IANES_2012: Frame = oldBaFrame({
  id: "ianes2012",
  name: "AT B.A. Ägyptologie, Altorientalische Philologie, Vorderasiatische und Palästina-Archäologie 2012",
  slotSources: [at("§ 1 Abs. 5", "S. 583"), at("§ 3 Abs. 1 S. 3", "S. 584")],
  gradeSources: [at("§ 29 Abs. 2", "S. 598"), at("§ 22 Abs. 3 S. 2", "S. 594")],
});
