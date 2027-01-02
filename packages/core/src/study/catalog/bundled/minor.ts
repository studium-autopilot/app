/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
import nfAfricanStudies from "../../../../data/catalogs/nf-african-literary-and-cultural-studies-po2024.json";
import nfRhetorik2019 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2019.json";
import nfRhetorik2023 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2023.json";
import nfRhetorik2026 from "../../../../data/catalogs/nf-allgemeine-rhetorik-po2026.json";
import nfSprachwissenschaft from "../../../../data/catalogs/nf-allgemeine-sprachwissenschaft-po2013.json";
import nfAnglistik from "../../../../data/catalogs/nf-anglistik-amerikanistik-po2016.json";
import nfBwl from "../../../../data/catalogs/nf-bwl-po2023.json";
import nfEas from "../../../../data/catalogs/nf-english-and-american-studies-po2022.json";
import nfEkw from "../../../../data/catalogs/nf-empirische-kulturwissenschaft-po2025.json";
import nfEkw2018 from "../../../../data/catalogs/nf-empirische-kulturwissenschaft-po2018.json";
import nfErziehungswissenschaft2018 from "../../../../data/catalogs/nf-erziehungswissenschaft-po2018.json";
import nfErziehungswissenschaft from "../../../../data/catalogs/nf-erziehungswissenschaft-po2026.json";
import nfEthnologie from "../../../../data/catalogs/nf-ethnologie-po2020.json";
import nfFranzoesisch2016 from "../../../../data/catalogs/nf-franzoesisch-po2016.json";
import nfFranzoesisch2022 from "../../../../data/catalogs/nf-franzoesisch-po2022.json";
import nfGermanistik from "../../../../data/catalogs/nf-germanistik-po2022.json";
import nfGermanistik2012 from "../../../../data/catalogs/nf-germanistik-po2012.json";
import nfGeschichtswissenschaft2012 from "../../../../data/catalogs/nf-geschichtswissenschaft-po2012.json";
import nfGeschichtswissenschaft from "../../../../data/catalogs/nf-geschichtswissenschaft-po2024.json";
import nfGriechisch from "../../../../data/catalogs/nf-griechisch-po2020.json";
import nfIndologie2012 from "../../../../data/catalogs/nf-indologie-po2012.json";
import nfIndologie2023 from "../../../../data/catalogs/nf-indologie-po2023.json";
import nfInternationaleLiteraturen from "../../../../data/catalogs/nf-internationale-literaturen-po2022.json";
import nfItalienisch2016 from "../../../../data/catalogs/nf-italienisch-po2016.json";
import nfItalienisch2022 from "../../../../data/catalogs/nf-italienisch-po2022.json";
import nfJudaistik from "../../../../data/catalogs/nf-judaistik-po2022.json";
import nfKoreanistik2019 from "../../../../data/catalogs/nf-koreanistik-po2019.json";
import nfKunstgeschichte2020 from "../../../../data/catalogs/nf-kunstgeschichte-po2020.json";
import nfLatein from "../../../../data/catalogs/nf-latein-po2020.json";
import nfMedienwissenschaft2019 from "../../../../data/catalogs/nf-medienwissenschaft-po2019.json";
import nfMedienwissenschaft2026 from "../../../../data/catalogs/nf-medienwissenschaft-po2026.json";
import nfPhil2021 from "../../../../data/catalogs/nf-philosophie-po2021.json";
import nfPhil2026 from "../../../../data/catalogs/nf-philosophie-po2026.json";
import nfPolitik2018 from "../../../../data/catalogs/nf-politikwissenschaft-po2018.json";
import nfPolitik2019 from "../../../../data/catalogs/nf-politikwissenschaft-po2019.json";
import nfPolitik from "../../../../data/catalogs/nf-politikwissenschaft-po2024.json";
import nfRechtswissenschaft from "../../../../data/catalogs/nf-rechtswissenschaft-po2020.json";
import nfSkandinavistik from "../../../../data/catalogs/nf-skandinavistik-mediaevistik-po2018.json";
import nfSoziologie2018 from "../../../../data/catalogs/nf-soziologie-po2018.json";
import nfSoziologie from "../../../../data/catalogs/nf-soziologie-po2023.json";
import nfSpanisch2016 from "../../../../data/catalogs/nf-spanisch-po2016.json";
import nfSpanisch2022 from "../../../../data/catalogs/nf-spanisch-po2022.json";
import nfUfg2021 from "../../../../data/catalogs/nf-ufg-po2021.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
  programme("minor", nfAfricanStudies),
  programme("minor", nfRhetorik2026),
  programme("minor", nfRhetorik2023),
  programme("minor", nfRhetorik2019),
  programme("minor", nfSprachwissenschaft),
  // Renamed English and American Studies with PO 2022, which keeps its students under PO 2016 until 31.03.2028 (BT § 11 S. 3).
  programme("minor", nfAnglistik, "nf-english-and-american-studies"),
  programme("minor", nfBwl),
  programme("minor", nfEas),
  programme("minor", nfEkw),
  programme("minor", nfEkw2018),
  programme("minor", nfErziehungswissenschaft),
  programme("minor", nfErziehungswissenschaft2018),
  programme("minor", nfEthnologie),
  programme("minor", nfFranzoesisch2022),
  programme("minor", nfFranzoesisch2016),
  programme("minor", nfGermanistik),
  programme("minor", nfGermanistik2012),
  programme("minor", nfGeschichtswissenschaft),
  programme("minor", nfGeschichtswissenschaft2012),
  programme("minor", nfGriechisch),
  programme("minor", nfIndologie2023),
  programme("minor", nfIndologie2012),
  programme("minor", nfInternationaleLiteraturen),
  programme("minor", nfItalienisch2022),
  programme("minor", nfItalienisch2016),
  programme("minor", nfJudaistik),
  programme("minor", nfKoreanistik2019),
  programme("minor", nfKunstgeschichte2020),
  programme("minor", nfLatein),
  programme("minor", nfMedienwissenschaft2026),
  programme("minor", nfMedienwissenschaft2019),
  programme("minor", nfPhil2026),
  programme("minor", nfPhil2021),
  programme("minor", nfPolitik),
  programme("minor", nfPolitik2019),
  programme("minor", nfPolitik2018),
  programme("minor", nfRechtswissenschaft),
  programme("minor", nfSkandinavistik),
  programme("minor", nfSoziologie),
  programme("minor", nfSoziologie2018),
  programme("minor", nfSpanisch2022),
  programme("minor", nfSpanisch2016),
  programme("minor", nfUfg2021),
  programme("minor", nfVwl),
];
