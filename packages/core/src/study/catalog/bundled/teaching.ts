/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedSport2015 from "../../../../data/catalogs/bed-sport-po2015.json";
import bedSport2026 from "../../../../data/catalogs/bed-sport-po2026.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medSport2018 from "../../../../data/catalogs/med-sport-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedSport2026),
  programme("teaching", bedSport2015),
  programme("teaching", medSport2018),
  programme("teaching", bedWiwi),
  programme("teaching", medWiwi),
];
