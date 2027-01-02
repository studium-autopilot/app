/**
 * The Bachelor programmes: single-subject ones and the Hauptfächer of a B.A. Kombinationsstudiengang (role `major`). One line
 * each, by name, as the picker lists them; a new catalog of this degree goes here.
 */
import baComputerlinguistik from "../../../../data/catalogs/ba-computerlinguistik-po2014.json";
import baErziehungswissenschaft from "../../../../data/catalogs/ba-erziehungswissenschaft-po2018.json";
import baLateinamerikastudien from "../../../../data/catalogs/ba-lateinamerikastudien-po2022.json";
import hfDeutschAlsZweitsprache from "../../../../data/catalogs/hf-deutsch-als-zweitsprache-po2022.json";
import hfFranzoesisch2016 from "../../../../data/catalogs/hf-franzoesisch-po2016.json";
import hfFranzoesisch2022 from "../../../../data/catalogs/hf-franzoesisch-po2022.json";
import hfGriechisch from "../../../../data/catalogs/hf-griechisch-po2020.json";
import hfItalienisch2016 from "../../../../data/catalogs/hf-italienisch-po2016.json";
import hfItalienisch2022 from "../../../../data/catalogs/hf-italienisch-po2022.json";
import hfLatein from "../../../../data/catalogs/hf-latein-po2020.json";
import hfPhil2021 from "../../../../data/catalogs/hf-philosophie-po2021.json";
import hfPhil2026 from "../../../../data/catalogs/hf-philosophie-po2026.json";
import baSozialeArbeit from "../../../../data/catalogs/ba-soziale-arbeit-und-weiterbildung-po2026.json";
import bscBiochemie2014 from "../../../../data/catalogs/bsc-biochemie-po2014.json";
import bscBioinformatik from "../../../../data/catalogs/bsc-bioinformatik-po2021.json";
import bscBiologie from "../../../../data/catalogs/bsc-biologie-po2024.json";
import bscChemie2014 from "../../../../data/catalogs/bsc-chemie-po2014.json";
import bscChemie2025 from "../../../../data/catalogs/bsc-chemie-po2025.json";
import bscGeographie from "../../../../data/catalogs/bsc-geographie-po2021.json";
import bscIba from "../../../../data/catalogs/bsc-iba-po2023.json";
import bscIe from "../../../../data/catalogs/bsc-ie-po2023.json";
import bscInformatik from "../../../../data/catalogs/bsc-informatik-po2021.json";
import bscKognitionswissenschaft from "../../../../data/catalogs/bsc-kognitionswissenschaft-po2022.json";
import bscMedieninformatik from "../../../../data/catalogs/bsc-medieninformatik-po2021.json";
import bscPhysik2013 from "../../../../data/catalogs/bsc-physik-po2013.json";
import bscPhysik2022 from "../../../../data/catalogs/bsc-physik-po2022.json";
import bscPsy2021 from "../../../../data/catalogs/bsc-psychologie-po2021.json";
import bscPsy2026 from "../../../../data/catalogs/bsc-psychologie-po2026.json";
import bscPsyPoly2021 from "../../../../data/catalogs/bsc-psychologie-polyvalent-po2021.json";
import bscPsyPoly2026 from "../../../../data/catalogs/bsc-psychologie-polyvalent-po2026.json";
import bscSportCoaching2026 from "../../../../data/catalogs/bsc-sportwissenschaft-coaching-im-sport-po2026.json";
import bscSportGesundheit2026 from "../../../../data/catalogs/bsc-sportwissenschaft-gesundheitsfoerderung-po2026.json";
import bscSportGesundheit2018 from "../../../../data/catalogs/bsc-sportwissenschaft-gesundheitsfoerderung-po2018.json";
import bscSportMedien2026 from "../../../../data/catalogs/bsc-sportwissenschaft-medien-und-kommunikation-po2026.json";
import bscSportMedien2018 from "../../../../data/catalogs/bsc-sportwissenschaft-medien-und-kommunikation-po2018.json";
import bscSportManagement2026 from "../../../../data/catalogs/bsc-sportwissenschaft-sportmanagement-po2026.json";
import bscSportManagement2018 from "../../../../data/catalogs/bsc-sportwissenschaft-sportmanagement-po2018.json";
import ecoba from "../../../../data/catalogs/ecoba-po2023.json";
import hfEas from "../../../../data/catalogs/hf-english-and-american-studies-po2022.json";
import hfEkw from "../../../../data/catalogs/hf-empirische-kulturwissenschaft-po2025.json";
import hfEkw2018 from "../../../../data/catalogs/hf-empirische-kulturwissenschaft-po2018.json";
import hfEthnologie from "../../../../data/catalogs/hf-ethnologie-po2020.json";
import hfGermanistik from "../../../../data/catalogs/hf-germanistik-po2022.json";
import hfGeschichtswissenschaft2012 from "../../../../data/catalogs/hf-geschichtswissenschaft-po2012.json";
import hfGeschichtswissenschaft from "../../../../data/catalogs/hf-geschichtswissenschaft-po2024.json";
import hfInternationaleLiteraturen from "../../../../data/catalogs/hf-internationale-literaturen-po2022.json";
import hfKoreanistik2019 from "../../../../data/catalogs/hf-koreanistik-po2019.json";
import hfKunstgeschichte2020 from "../../../../data/catalogs/hf-kunstgeschichte-po2020.json";
import hfMedienwissenschaft2019 from "../../../../data/catalogs/hf-medienwissenschaft-po2019.json";
import hfMedienwissenschaft2026 from "../../../../data/catalogs/hf-medienwissenschaft-po2026.json";
import hfPolitik2018 from "../../../../data/catalogs/hf-politikwissenschaft-po2018.json";
import hfPolitik2019 from "../../../../data/catalogs/hf-politikwissenschaft-po2019.json";
import hfPolitik from "../../../../data/catalogs/hf-politikwissenschaft-po2024.json";
import hfRhetorik2019 from "../../../../data/catalogs/hf-allgemeine-rhetorik-po2019.json";
import hfRhetorik2023 from "../../../../data/catalogs/hf-allgemeine-rhetorik-po2023.json";
import hfRhetorik2026 from "../../../../data/catalogs/hf-allgemeine-rhetorik-po2026.json";
import hfSoziologie2018 from "../../../../data/catalogs/hf-soziologie-po2018.json";
import hfSoziologie from "../../../../data/catalogs/hf-soziologie-po2023.json";
import hfSprachwissenschaft from "../../../../data/catalogs/hf-allgemeine-sprachwissenschaft-po2013.json";
import hfAnglistik from "../../../../data/catalogs/hf-anglistik-amerikanistik-po2016.json";
import hfGermanistik2012 from "../../../../data/catalogs/hf-germanistik-po2012.json";
import hfSpanisch2016 from "../../../../data/catalogs/hf-spanisch-po2016.json";
import hfSpanisch2022 from "../../../../data/catalogs/hf-spanisch-po2022.json";
import hfUfg2021 from "../../../../data/catalogs/hf-ufg-po2021.json";
import { programme, type Bundled } from "./entry";

export const BACHELOR: readonly Bundled[] = [
  programme("bachelor", hfRhetorik2026),
  programme("bachelor", hfRhetorik2023),
  programme("bachelor", hfRhetorik2019),
  programme("bachelor", hfSprachwissenschaft),
  // Renamed English and American Studies with PO 2022, which keeps its students under PO 2016 until 31.03.2028 (BT § 15 S. 3).
  programme("bachelor", hfAnglistik, "hf-english-and-american-studies"),
  programme("bachelor", baComputerlinguistik),
  programme("bachelor", hfDeutschAlsZweitsprache),
  programme("bachelor", hfEas),
  programme("bachelor", hfEkw),
  programme("bachelor", hfEkw2018),
  // Renamed with PO 2026, which keeps its students under PO 2018 until 31.03.2030 (BT SAW § 14 S. 3).
  programme("bachelor", baErziehungswissenschaft, "ba-soziale-arbeit-und-weiterbildung"),
  programme("bachelor", hfEthnologie),
  programme("bachelor", hfFranzoesisch2022),
  programme("bachelor", hfFranzoesisch2016),
  programme("bachelor", hfGermanistik),
  programme("bachelor", hfGermanistik2012),
  programme("bachelor", hfGeschichtswissenschaft),
  programme("bachelor", hfGeschichtswissenschaft2012),
  programme("bachelor", hfGriechisch),
  programme("bachelor", hfInternationaleLiteraturen),
  programme("bachelor", hfItalienisch2022),
  programme("bachelor", hfItalienisch2016),
  programme("bachelor", hfLatein),
  programme("bachelor", hfPhil2026),
  programme("bachelor", hfPhil2021),
  programme("bachelor", hfPolitik),
  programme("bachelor", hfPolitik2019),
  programme("bachelor", hfPolitik2018),
  programme("bachelor", baSozialeArbeit),
  programme("bachelor", hfSoziologie),
  programme("bachelor", hfSoziologie2018),
  programme("bachelor", hfSpanisch2022),
  programme("bachelor", hfSpanisch2016),
  programme("bachelor", bscBiochemie2014),
  programme("bachelor", bscBioinformatik),
  programme("bachelor", bscBiologie),
  programme("bachelor", bscChemie2025),
  programme("bachelor", bscChemie2014),
  programme("bachelor", ecoba),
  programme("bachelor", bscGeographie),
  programme("bachelor", bscInformatik),
  programme("bachelor", bscIba),
  programme("bachelor", bscIe),
  programme("bachelor", bscKognitionswissenschaft),
  programme("bachelor", hfKoreanistik2019),
  programme("bachelor", hfKunstgeschichte2020),
  programme("bachelor", bscMedieninformatik),
  programme("bachelor", baLateinamerikastudien),
  programme("bachelor", hfMedienwissenschaft2026),
  programme("bachelor", hfMedienwissenschaft2019),
  programme("bachelor", bscPhysik2022),
  programme("bachelor", bscPhysik2013),
  programme("bachelor", bscPsy2026),
  programme("bachelor", bscPsy2021),
  programme("bachelor", bscPsyPoly2026),
  programme("bachelor", bscPsyPoly2021),
  programme("bachelor", bscSportCoaching2026),
  programme("bachelor", bscSportGesundheit2026),
  programme("bachelor", bscSportGesundheit2018),
  programme("bachelor", bscSportMedien2026),
  programme("bachelor", bscSportMedien2018),
  programme("bachelor", bscSportManagement2026),
  programme("bachelor", bscSportManagement2018),
  programme("bachelor", hfUfg2021),
];
