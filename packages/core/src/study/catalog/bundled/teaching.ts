/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedPhysik2015 from "../../../../data/catalogs/bed-physik-po2015.json";
import bedPhysik2025 from "../../../../data/catalogs/bed-physik-po2025.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medPhysik2018 from "../../../../data/catalogs/med-physik-po2018.json";
import medPhysik2025 from "../../../../data/catalogs/med-physik-po2025.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedPhysik2025),
  programme("teaching", bedPhysik2015),
  programme("teaching", bedWiwi),
  programme("teaching", medPhysik2025),
  programme("teaching", medPhysik2018),
  programme("teaching", medWiwi),
];
