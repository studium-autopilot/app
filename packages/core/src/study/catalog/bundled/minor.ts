/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfSoziologie2018 from "../../../../data/catalogs/nf-soziologie-po2018.json";
import nfSoziologie from "../../../../data/catalogs/nf-soziologie-po2023.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfSoziologie),
  programme("minor", nfSoziologie2018),
  programme("minor", nfVwl),
];
