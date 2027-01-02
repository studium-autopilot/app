/**
 * The Nebenfächer of a Bachelor (role `minor`), also those picked on their own. One line each, by name, as the picker lists
 * them; a new catalog of this degree goes here.
 */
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
import nfEvangelischeTheologie from "../../../../data/catalogs/nf-evangelische-theologie-po2014.json";
import nfGermanistik from "../../../../data/catalogs/nf-germanistik-po2022.json";
import nfGermanistik2012 from "../../../../data/catalogs/nf-germanistik-po2012.json";
import nfGeschichtswissenschaft2012 from "../../../../data/catalogs/nf-geschichtswissenschaft-po2012.json";
import nfGeschichtswissenschaft from "../../../../data/catalogs/nf-geschichtswissenschaft-po2024.json";
import nfInternationaleLiteraturen from "../../../../data/catalogs/nf-internationale-literaturen-po2022.json";
import nfKlassischeArchaeologie2012 from "../../../../data/catalogs/nf-klassische-archaeologie-po2012.json";
import nfKlassischeArchaeologie from "../../../../data/catalogs/nf-klassische-archaeologie-po2021.json";
import nfKoreanistik2019 from "../../../../data/catalogs/nf-koreanistik-po2019.json";
import nfKunstgeschichte2020 from "../../../../data/catalogs/nf-kunstgeschichte-po2020.json";
import nfMedienwissenschaft2019 from "../../../../data/catalogs/nf-medienwissenschaft-po2019.json";
import nfMedienwissenschaft2026 from "../../../../data/catalogs/nf-medienwissenschaft-po2026.json";
import nfMusikwissenschaft from "../../../../data/catalogs/nf-musikwissenschaft-po2020.json";
import nfNaturwissenschaftlicheArchaeologie from "../../../../data/catalogs/nf-naturwissenschaftliche-archaeologie-po2015.json";
import nfPalaeoanthropologie from "../../../../data/catalogs/nf-palaeoanthropologie-po2015.json";
import nfPhil2021 from "../../../../data/catalogs/nf-philosophie-po2021.json";
import nfPhil2026 from "../../../../data/catalogs/nf-philosophie-po2026.json";
import nfPolitik2018 from "../../../../data/catalogs/nf-politikwissenschaft-po2018.json";
import nfPolitik2019 from "../../../../data/catalogs/nf-politikwissenschaft-po2019.json";
import nfPolitik from "../../../../data/catalogs/nf-politikwissenschaft-po2024.json";
import nfRechtswissenschaft from "../../../../data/catalogs/nf-rechtswissenschaft-po2020.json";
import nfSoziologie2018 from "../../../../data/catalogs/nf-soziologie-po2018.json";
import nfSoziologie from "../../../../data/catalogs/nf-soziologie-po2023.json";
import nfUfg2021 from "../../../../data/catalogs/nf-ufg-po2021.json";
import nfVwl from "../../../../data/catalogs/nf-vwl-po2023.json";
import { programme, type Bundled } from "./entry";

export const MINOR: readonly Bundled[] = [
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
  programme("minor", nfEvangelischeTheologie),
  programme("minor", nfGermanistik),
  programme("minor", nfGermanistik2012),
  programme("minor", nfGeschichtswissenschaft),
  programme("minor", nfGeschichtswissenschaft2012),
  programme("minor", nfInternationaleLiteraturen),
  programme("minor", nfKlassischeArchaeologie),
  programme("minor", nfKlassischeArchaeologie2012),
  programme("minor", nfKoreanistik2019),
  programme("minor", nfKunstgeschichte2020),
  programme("minor", nfMedienwissenschaft2026),
  programme("minor", nfMedienwissenschaft2019),
  programme("minor", nfMusikwissenschaft),
  programme("minor", nfNaturwissenschaftlicheArchaeologie),
  programme("minor", nfPalaeoanthropologie),
  programme("minor", nfPhil2026),
  programme("minor", nfPhil2021),
  programme("minor", nfPolitik),
  programme("minor", nfPolitik2019),
  programme("minor", nfPolitik2018),
  programme("minor", nfRechtswissenschaft),
  programme("minor", nfSoziologie),
  programme("minor", nfSoziologie2018),
  programme("minor", nfUfg2021),
  programme("minor", nfVwl),
];
