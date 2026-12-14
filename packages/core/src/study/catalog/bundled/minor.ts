/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfSprachwissenschaft from "../../../../data/catalogs/nf-allgemeine-sprachwissenschaft-po2013.json";
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfGermanistik2012 from "../../../../data/catalogs/nf-germanistik-po2012.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfSprachwissenschaft),
  programme("minor", nfBwl),
  programme("minor", nfGermanistik2012),
  programme("minor", nfVwl),
];
