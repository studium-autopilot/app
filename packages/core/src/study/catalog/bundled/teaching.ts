/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedFranzoesisch2015 from "../../../../data/catalogs/bed-franzoesisch-po2015.json";
import bedFranzoesisch2022 from "../../../../data/catalogs/bed-franzoesisch-po2022.json";
import bedSpanisch2015 from "../../../../data/catalogs/bed-spanisch-po2015.json";
import bedSpanisch2022 from "../../../../data/catalogs/bed-spanisch-po2022.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medFranzoesisch2022 from "../../../../data/catalogs/med-franzoesisch-po2022.json";
import medSpanisch2022 from "../../../../data/catalogs/med-spanisch-po2022.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedFranzoesisch2022),
  programme("teaching", bedFranzoesisch2015),
  programme("teaching", medFranzoesisch2022),
  programme("teaching", bedSpanisch2022),
  programme("teaching", bedSpanisch2015),
  programme("teaching", medSpanisch2022),
  programme("teaching", bedWiwi),
  programme("teaching", medWiwi),
];
