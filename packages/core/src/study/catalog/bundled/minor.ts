/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfPhil2021 from "../../../../data/catalogs/nf-philosophie-po2021.json";
import nfPhil2026 from "../../../../data/catalogs/nf-philosophie-po2026.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfPhil2026),
  programme("minor", nfPhil2021),
  programme("minor", nfVwl),
];
