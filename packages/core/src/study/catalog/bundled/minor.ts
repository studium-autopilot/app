/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfEas from "../../../../data/catalogs/nf-english-and-american-studies-po2022.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfEas),
  programme("minor", nfVwl),
];
