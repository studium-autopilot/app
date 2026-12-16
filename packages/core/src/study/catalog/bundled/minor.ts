/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfSprachwissenschaft from "../../../../data/catalogs/nf-allgemeine-sprachwissenschaft-po2013.json";
import nfAnglistik from "../../../../data/catalogs/nf-anglistik-amerikanistik-po2016.json";
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfSprachwissenschaft),
  // Renamed English and American Studies with PO 2022, which keeps its students under PO 2016 until 31.03.2028 (BT § 11 S. 3).
  programme("minor", nfAnglistik, "nf-english-and-american-studies"),
  programme("minor", nfBwl),
  programme("minor", nfVwl),
];
