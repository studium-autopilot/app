/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedGeschichte from "../../../../data/catalogs/bed-geschichte-po2015.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medGeschichte from "../../../../data/catalogs/med-geschichte-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedGeschichte),
  programme("teaching", bedWiwi),
  programme("teaching", medGeschichte),
  programme("teaching", medWiwi),
];
