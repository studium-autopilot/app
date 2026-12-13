/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedEvTheol from "../../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medEvTheol from "../../../../data/catalogs/med-evangelische-theologie-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedEvTheol),
  programme("teaching", bedWiwi),
  programme("teaching", medEvTheol),
  programme("teaching", medWiwi),
];
