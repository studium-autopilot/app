/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfErziehungswissenschaft2018 from "../../../../data/catalogs/nf-erziehungswissenschaft-po2018.json";
import nfErziehungswissenschaft from "../../../../data/catalogs/nf-erziehungswissenschaft-po2026.json";
import nfEthnologie from "../../../../data/catalogs/nf-ethnologie-po2020.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfErziehungswissenschaft),
  programme("minor", nfErziehungswissenschaft2018),
  programme("minor", nfEthnologie),
  programme("minor", nfVwl),
];
