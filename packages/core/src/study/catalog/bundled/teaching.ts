/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedPolitik2015 from "../../../../data/catalogs/bed-politikwissenschaft-po2015.json";
import bedPolitik2018 from "../../../../data/catalogs/bed-politikwissenschaft-po2018.json";
import bedPolitik from "../../../../data/catalogs/bed-politikwissenschaft-po2024.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medPolitik from "../../../../data/catalogs/med-politikwissenschaft-po2024.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedPolitik),
  programme("teaching", bedPolitik2018),
  programme("teaching", bedPolitik2015),
  programme("teaching", bedWiwi),
  programme("teaching", medPolitik),
  programme("teaching", medWiwi),
];
