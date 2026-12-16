/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedChemie2015 from "../../../../data/catalogs/bed-chemie-po2015.json";
import bedChemie2025 from "../../../../data/catalogs/bed-chemie-po2025.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medChemie2018 from "../../../../data/catalogs/med-chemie-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedChemie2025),
  programme("teaching", bedChemie2015),
  programme("teaching", bedWiwi),
  programme("teaching", medChemie2018),
  programme("teaching", medWiwi),
];
