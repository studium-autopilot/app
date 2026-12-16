/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedBiologie2015 from "../../../../data/catalogs/bed-biologie-po2015.json";
import bedBiologie2024 from "../../../../data/catalogs/bed-biologie-po2024.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medBiologie2024 from "../../../../data/catalogs/med-biologie-po2024.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedBiologie2024),
  programme("teaching", bedBiologie2015),
  programme("teaching", bedWiwi),
  programme("teaching", medBiologie2024),
  programme("teaching", medWiwi),
];
