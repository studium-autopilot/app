/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfRechtswissenschaft from "../../../../data/catalogs/nf-rechtswissenschaft-po2020.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfRechtswissenschaft),
  programme("minor", nfVwl),
];
