/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedBiwi from "../../../../data/catalogs/bed-bildungswissenschaften-po2015.json";
import bedEnglisch2015 from "../../../../data/catalogs/bed-englisch-po2015.json";
import bedEnglisch2022 from "../../../../data/catalogs/bed-englisch-po2022.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medBiwi from "../../../../data/catalogs/med-bildungswissenschaften-po2018.json";
import medEnglisch from "../../../../data/catalogs/med-englisch-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedBiwi),
  programme("teaching", bedEnglisch2022),
  programme("teaching", bedEnglisch2015),
  programme("teaching", bedWiwi),
  programme("teaching", medBiwi),
  programme("teaching", medEnglisch),
  programme("teaching", medWiwi),
];
