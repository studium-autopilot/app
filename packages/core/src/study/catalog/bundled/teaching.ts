/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedGeographie2021 from "../../../../data/catalogs/bed-geographie-po2021.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medGeographie2021 from "../../../../data/catalogs/med-geographie-po2021.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedGeographie2021),
  programme("teaching", bedWiwi),
  programme("teaching", medGeographie2021),
  programme("teaching", medWiwi),
];
