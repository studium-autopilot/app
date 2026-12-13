/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfRhetorik2019 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2019.json";
import nfRhetorik2023 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2023.json";
import nfRhetorik2026 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2026.json";
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfRhetorik2026),
  programme("minor", nfRhetorik2023),
  programme("minor", nfRhetorik2019),
  programme("minor", nfBwl),
  programme("minor", nfVwl),
];
