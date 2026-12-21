/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedEvTheol from "../../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import bedGeographie2021 from "../../../../data/catalogs/bed-geographie-po2021.json";
import bedGeschichte from "../../../../data/catalogs/bed-geschichte-po2015.json";
import bedMathematik2018 from "../../../../data/catalogs/bed-mathematik-po2018.json";
import bedMathematik2026 from "../../../../data/catalogs/bed-mathematik-po2026.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medEvTheol from "../../../../data/catalogs/med-evangelische-theologie-po2018.json";
import medGeographie2021 from "../../../../data/catalogs/med-geographie-po2021.json";
import medGeschichte from "../../../../data/catalogs/med-geschichte-po2018.json";
import medMathematik2018 from "../../../../data/catalogs/med-mathematik-po2018.json";
import medMathematik2026 from "../../../../data/catalogs/med-mathematik-po2026.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedEvTheol),
  programme("teaching", bedGeographie2021),
  programme("teaching", bedGeschichte),
  programme("teaching", bedMathematik2026),
  programme("teaching", bedMathematik2018),
  programme("teaching", bedWiwi),
  programme("teaching", medEvTheol),
  programme("teaching", medGeographie2021),
  programme("teaching", medGeschichte),
  programme("teaching", medMathematik2026),
  programme("teaching", medMathematik2018),
  programme("teaching", medWiwi),
];
