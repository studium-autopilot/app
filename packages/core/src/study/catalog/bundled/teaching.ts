/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedBiologie2015 from "../../../../data/catalogs/bed-biologie-po2015.json";
import bedBiologie2024 from "../../../../data/catalogs/bed-biologie-po2024.json";
import bedBiwi from "../../../../data/catalogs/bed-bildungswissenschaften-po2015.json";
import bedChemie2015 from "../../../../data/catalogs/bed-chemie-po2015.json";
import bedChemie2025 from "../../../../data/catalogs/bed-chemie-po2025.json";
import bedChinesisch from "../../../../data/catalogs/bed-chinesisch-po2020.json";
import bedDeutsch from "../../../../data/catalogs/bed-deutsch-po2022.json";
import bedDeutsch2015 from "../../../../data/catalogs/bed-deutsch-po2015.json";
import bedEnglisch2015 from "../../../../data/catalogs/bed-englisch-po2015.json";
import bedEnglisch2022 from "../../../../data/catalogs/bed-englisch-po2022.json";
import bedEvTheol from "../../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import bedFranzoesisch2015 from "../../../../data/catalogs/bed-franzoesisch-po2015.json";
import bedFranzoesisch2022 from "../../../../data/catalogs/bed-franzoesisch-po2022.json";
import bedGeographie2021 from "../../../../data/catalogs/bed-geographie-po2021.json";
import bedGeschichte from "../../../../data/catalogs/bed-geschichte-po2015.json";
import bedMathematik2018 from "../../../../data/catalogs/bed-mathematik-po2018.json";
import bedMathematik2026 from "../../../../data/catalogs/bed-mathematik-po2026.json";
import bedPhil2015 from "../../../../data/catalogs/bed-philosophie-ethik-po2015.json";
import bedPhil2026 from "../../../../data/catalogs/bed-philosophie-ethik-po2026.json";
import bedPhysik2015 from "../../../../data/catalogs/bed-physik-po2015.json";
import bedPhysik2025 from "../../../../data/catalogs/bed-physik-po2025.json";
import bedPolitik2018 from "../../../../data/catalogs/bed-politikwissenschaft-po2018.json";
import bedPolitik from "../../../../data/catalogs/bed-politikwissenschaft-po2024.json";
import bedRussisch from "../../../../data/catalogs/bed-russisch-po2015.json";
import bedSpanisch2015 from "../../../../data/catalogs/bed-spanisch-po2015.json";
import bedSpanisch2022 from "../../../../data/catalogs/bed-spanisch-po2022.json";
import bedSport2015 from "../../../../data/catalogs/bed-sport-po2015.json";
import bedSport2026 from "../../../../data/catalogs/bed-sport-po2026.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medBiologie2024 from "../../../../data/catalogs/med-biologie-po2024.json";
import medBiwi from "../../../../data/catalogs/med-bildungswissenschaften-po2018.json";
import medChemie2018 from "../../../../data/catalogs/med-chemie-po2018.json";
import medChinesisch from "../../../../data/catalogs/med-chinesisch-po2020.json";
import medDeutsch from "../../../../data/catalogs/med-deutsch-po2022.json";
import medEnglisch from "../../../../data/catalogs/med-englisch-po2018.json";
import medEvTheol from "../../../../data/catalogs/med-evangelische-theologie-po2018.json";
import medFranzoesisch2022 from "../../../../data/catalogs/med-franzoesisch-po2022.json";
import medGeographie2021 from "../../../../data/catalogs/med-geographie-po2021.json";
import medGeschichte from "../../../../data/catalogs/med-geschichte-po2018.json";
import medMathematik2018 from "../../../../data/catalogs/med-mathematik-po2018.json";
import medMathematik2026 from "../../../../data/catalogs/med-mathematik-po2026.json";
import medPhil2018 from "../../../../data/catalogs/med-philosophie-ethik-po2018.json";
import medPhil2026 from "../../../../data/catalogs/med-philosophie-ethik-po2026.json";
import medPhysik2018 from "../../../../data/catalogs/med-physik-po2018.json";
import medPhysik2025 from "../../../../data/catalogs/med-physik-po2025.json";
import medPolitik from "../../../../data/catalogs/med-politikwissenschaft-po2024.json";
import medRussisch from "../../../../data/catalogs/med-russisch-po2018.json";
import medSpanisch2022 from "../../../../data/catalogs/med-spanisch-po2022.json";
import medSport2018 from "../../../../data/catalogs/med-sport-po2018.json";
import medWiwi from "../../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import { programme, type Bundled } from "./entry";

export const TEACHING: readonly Bundled[] = [
  programme("teaching", bedBiologie2024),
  programme("teaching", bedBiologie2015),
  programme("teaching", bedBiwi),
  programme("teaching", bedChemie2025),
  programme("teaching", bedChemie2015),
  programme("teaching", bedChinesisch),
  programme("teaching", bedDeutsch),
  programme("teaching", bedDeutsch2015),
  programme("teaching", bedEnglisch2022),
  programme("teaching", bedEnglisch2015),
  programme("teaching", bedEvTheol),
  programme("teaching", bedFranzoesisch2022),
  programme("teaching", bedFranzoesisch2015),
  programme("teaching", bedGeographie2021),
  programme("teaching", bedGeschichte),
  programme("teaching", bedMathematik2026),
  programme("teaching", bedMathematik2018),
  programme("teaching", bedPhil2026),
  programme("teaching", bedPhil2015),
  programme("teaching", bedPhysik2025),
  programme("teaching", bedPhysik2015),
  programme("teaching", bedPolitik),
  programme("teaching", bedPolitik2018),
  programme("teaching", bedRussisch),
  programme("teaching", bedSport2026),
  programme("teaching", bedSport2015),
  programme("teaching", medFranzoesisch2022),
  programme("teaching", bedSpanisch2022),
  programme("teaching", bedSpanisch2015),
  programme("teaching", medSpanisch2022),
  programme("teaching", medSport2018),
  programme("teaching", bedWiwi),
  programme("teaching", medBiologie2024),
  programme("teaching", medBiwi),
  programme("teaching", medChemie2018),
  programme("teaching", medChinesisch),
  programme("teaching", medDeutsch),
  programme("teaching", medEnglisch),
  programme("teaching", medEvTheol),
  programme("teaching", medGeographie2021),
  programme("teaching", medGeschichte),
  programme("teaching", medMathematik2026),
  programme("teaching", medMathematik2018),
  programme("teaching", medPhil2026),
  programme("teaching", medPhil2018),
  programme("teaching", medPhysik2025),
  programme("teaching", medPhysik2018),
  programme("teaching", medPolitik),
  programme("teaching", medRussisch),
  programme("teaching", medWiwi),
];
