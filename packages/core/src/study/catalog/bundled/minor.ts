/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfEkw from "../../../../data/catalogs/nf-empirische-kulturwissenschaft-po2025.json";
import nfEkw2018 from "../../../../data/catalogs/nf-empirische-kulturwissenschaft-po2018.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfEkw),
  programme("minor", nfEkw2018),
  programme("minor", nfVwl),
];
