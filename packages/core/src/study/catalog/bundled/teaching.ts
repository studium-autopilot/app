/**
 * Lehramt (B.Ed., M.Ed.): the subjects (role `subject`) and the Bildungswissenschaften (role `education`). One line each, by
 * name, as the picker lists them; a new catalog of this degree goes here.
 */
import bedBiologie2015 from "../../../../data/catalogs/bed-biologie-po2015.json";
import bedBiologie2024 from "../../../../data/catalogs/bed-biologie-po2024.json";
import bedBiwi from "../../../../data/catalogs/bed-bildungswissenschaften-po2015.json";
import bedChemie2015 from "../../../../data/catalogs/bed-chemie-po2015.json";
import bedChemie2025 from "../../../../data/catalogs/bed-chemie-po2025.json";
import bedDeutsch from "../../../../data/catalogs/bed-deutsch-po2022.json";
import bedDeutsch2015 from "../../../../data/catalogs/bed-deutsch-po2015.json";
import bedEnglisch2015 from "../../../../data/catalogs/bed-englisch-po2015.json";
import bedEnglisch2022 from "../../../../data/catalogs/bed-englisch-po2022.json";
import bedEvTheol from "../../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import bedFranzoesisch2015 from "../../../../data/catalogs/bed-franzoesisch-po2015.json";
import bedFranzoesisch2022 from "../../../../data/catalogs/bed-franzoesisch-po2022.json";
import bedGeographie2021 from "../../../../data/catalogs/bed-geographie-po2021.json";
import bedGeschichte from "../../../../data/catalogs/bed-geschichte-po2015.json";
import bedGriechisch from "../../../../data/catalogs/bed-griechisch-po2015.json";
import bedInformatik2021 from "../../../../data/catalogs/bed-informatik-po2021.json";
import bedIslam2020 from "../../../../data/catalogs/bed-islamische-religionslehre-po2020.json";
import bedItalienisch2015 from "../../../../data/catalogs/bed-italienisch-po2015.json";
import bedItalienisch2022 from "../../../../data/catalogs/bed-italienisch-po2022.json";
import bedKathTheol from "../../../../data/catalogs/bed-katholische-theologie-po2015.json";
import bedLatein from "../../../../data/catalogs/bed-latein-po2015.json";
import bedMathematik2018 from "../../../../data/catalogs/bed-mathematik-po2018.json";
import bedMathematik2026 from "../../../../data/catalogs/bed-mathematik-po2026.json";
import bedNwt2015 from "../../../../data/catalogs/bed-nwt-po2015.json";
import bedNwt2025 from "../../../../data/catalogs/bed-nwt-po2025.json";
import bedPhil2015 from "../../../../data/catalogs/bed-philosophie-ethik-po2015.json";
import bedPhil2026 from "../../../../data/catalogs/bed-philosophie-ethik-po2026.json";
import bedPhysik2015 from "../../../../data/catalogs/bed-physik-po2015.json";
import bedPhysik2025 from "../../../../data/catalogs/bed-physik-po2025.json";
import bedPolitik2018 from "../../../../data/catalogs/bed-politikwissenschaft-po2018.json";
import bedPolitik from "../../../../data/catalogs/bed-politikwissenschaft-po2024.json";
import bedSpanisch2015 from "../../../../data/catalogs/bed-spanisch-po2015.json";
import bedSpanisch2022 from "../../../../data/catalogs/bed-spanisch-po2022.json";
import bedSport2015 from "../../../../data/catalogs/bed-sport-po2015.json";
import bedSport2026 from "../../../../data/catalogs/bed-sport-po2026.json";
import bedWiwi from "../../../../data/catalogs/bed-wiwi-po2015.json";
import medBiologie2024 from "../../../../data/catalogs/med-biologie-po2024.json";
import medBiwi from "../../../../data/catalogs/med-bildungswissenschaften-po2018.json";
import medChemie2018 from "../../../../data/catalogs/med-chemie-po2018.json";
import medDeutsch from "../../../../data/catalogs/med-deutsch-po2022.json";
import medEnglisch from "../../../../data/catalogs/med-englisch-po2018.json";
import medEvTheol from "../../../../data/catalogs/med-evangelische-theologie-po2018.json";
import medFranzoesisch2022 from "../../../../data/catalogs/med-franzoesisch-po2022.json";
import medGeographie2021 from "../../../../data/catalogs/med-geographie-po2021.json";
import medGeschichte from "../../../../data/catalogs/med-geschichte-po2018.json";
import medInformatik2021 from "../../../../data/catalogs/med-informatik-po2021.json";
import medIslam2020 from "../../../../data/catalogs/med-islamische-religionslehre-po2020.json";
import medItalienisch2022 from "../../../../data/catalogs/med-italienisch-po2022.json";
import medKathTheol from "../../../../data/catalogs/med-katholische-theologie-po2018.json";
import medLatein from "../../../../data/catalogs/med-latein-po2018.json";
import medMathematik2018 from "../../../../data/catalogs/med-mathematik-po2018.json";
import medMathematik2026 from "../../../../data/catalogs/med-mathematik-po2026.json";
import medNwt2018 from "../../../../data/catalogs/med-nwt-po2018.json";
import medNwt2025 from "../../../../data/catalogs/med-nwt-po2025.json";
import medPhil2018 from "../../../../data/catalogs/med-philosophie-ethik-po2018.json";
import medPhil2026 from "../../../../data/catalogs/med-philosophie-ethik-po2026.json";
import medPhysik2018 from "../../../../data/catalogs/med-physik-po2018.json";
import medPhysik2025 from "../../../../data/catalogs/med-physik-po2025.json";
import medPolitik from "../../../../data/catalogs/med-politikwissenschaft-po2024.json";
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
  programme("teaching", bedDeutsch),
  programme("teaching", bedDeutsch2015),
  programme("teaching", bedEnglisch2022),
  programme("teaching", bedEnglisch2015),
  programme("teaching", bedEvTheol),
  programme("teaching", bedFranzoesisch2022),
  programme("teaching", bedFranzoesisch2015),
  programme("teaching", bedGeographie2021),
  programme("teaching", bedGeschichte),
  programme("teaching", bedGriechisch),
  programme("teaching", bedInformatik2021),
  programme("teaching", bedIslam2020),
  programme("teaching", bedItalienisch2022),
  programme("teaching", bedItalienisch2015),
  programme("teaching", bedKathTheol),
  programme("teaching", bedLatein),
  programme("teaching", bedMathematik2026),
  programme("teaching", bedMathematik2018),
  programme("teaching", bedNwt2025),
  programme("teaching", bedNwt2015),
  programme("teaching", bedPhil2026),
  programme("teaching", bedPhil2015),
  programme("teaching", bedPhysik2025),
  programme("teaching", bedPhysik2015),
  programme("teaching", bedPolitik),
  programme("teaching", bedPolitik2018),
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
  programme("teaching", medDeutsch),
  programme("teaching", medEnglisch),
  programme("teaching", medEvTheol),
  programme("teaching", medGeographie2021),
  programme("teaching", medGeschichte),
  programme("teaching", medInformatik2021),
  programme("teaching", medIslam2020),
  programme("teaching", medItalienisch2022),
  programme("teaching", medKathTheol),
  programme("teaching", medLatein),
  programme("teaching", medMathematik2026),
  programme("teaching", medMathematik2018),
  programme("teaching", medNwt2025),
  programme("teaching", medNwt2018),
  programme("teaching", medPhil2026),
  programme("teaching", medPhil2018),
  programme("teaching", medPhysik2025),
  programme("teaching", medPhysik2018),
  programme("teaching", medPolitik),
  programme("teaching", medWiwi),
];
