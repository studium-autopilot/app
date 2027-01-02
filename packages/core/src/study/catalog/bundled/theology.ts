/** The bundled programmes for the Protestant ministry, by name: the university's Diplom and the church's own degree. */
import diplomEvangelischeTheologie from "../../../../data/catalogs/evtheol-diplom-po2019.json";
import kirchlicherAbschluss from "../../../../data/catalogs/evtheol-kirchlicher-abschluss-po2010.json";
import { programme, type Bundled } from "./entry";

export const THEOLOGY: readonly Bundled[] = [
  programme("theology", diplomEvangelischeTheologie),
  programme("theology", kirchlicherAbschluss),
];
