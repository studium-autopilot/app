/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfPolitik2018 from "../../../../data/catalogs/nf-politikwissenschaft-po2018.json";
import nfPolitik2019 from "../../../../data/catalogs/nf-politikwissenschaft-po2019.json";
import nfPolitik from "../../../../data/catalogs/nf-politikwissenschaft-po2024.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfBwl),
  programme("minor", nfPolitik),
  programme("minor", nfPolitik2019),
  programme("minor", nfPolitik2018),
  programme("minor", nfVwl),
];
