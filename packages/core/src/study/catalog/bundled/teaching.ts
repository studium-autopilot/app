/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedPhil2015 from "../../../../data/catalogs/bed-philosophie-ethik-po2015.json";
import bedPhil2026 from "../../../../data/catalogs/bed-philosophie-ethik-po2026.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medPhil2018 from "../../../../data/catalogs/med-philosophie-ethik-po2018.json";
import medPhil2026 from "../../../../data/catalogs/med-philosophie-ethik-po2026.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedPhil2026),
  programme("teaching", bedPhil2015),
  programme("teaching", bedWiwi),
  programme("teaching", medPhil2026),
  programme("teaching", medPhil2018),
  programme("teaching", medWiwi),
];
