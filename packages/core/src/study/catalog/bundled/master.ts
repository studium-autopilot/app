/**
 * The Master programmes. One line each, by name, as the picker lists them; a new catalog of this degree goes here.
 */
import maBildungErziehung2017 from "../../../../data/catalogs/ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2017.json";
import maBildungErziehung2025 from "../../../../data/catalogs/ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2025.json";
import maComputerlinguistik from "../../../../data/catalogs/ma-computerlinguistik-po2013.json";
import maDeutscheLiteratur from "../../../../data/catalogs/ma-deutsche-literatur-po2022.json";
import maEkw from "../../../../data/catalogs/ma-empirische-kulturwissenschaft-po2024.json";
import maEnglishLiteratures from "../../../../data/catalogs/ma-english-literatures-and-cultures-po2021.json";
import maErwachsenenbildung2012 from "../../../../data/catalogs/ma-erwachsenenbildung-weiterbildung-po2012.json";
import maErwachsenenbildung2025 from "../../../../data/catalogs/ma-erwachsenenbildung-weiterbildung-po2025.json";
import maLiteraturKulturtheorie from "../../../../data/catalogs/ma-literatur-und-kulturtheorie-po2022.json";
import maMedienwissenschaft2019 from "../../../../data/catalogs/ma-medienwissenschaft-po2019.json";
import maMedienwissenschaft2026 from "../../../../data/catalogs/ma-medienwissenschaft-po2026.json";
import maPeaceResearch from "../../../../data/catalogs/ma-peace-research-and-international-relations-po2024.json";
import maPublicPolicy from "../../../../data/catalogs/ma-public-policy-and-social-change-po2022.json";
import maSchulforschung2012 from "../../../../data/catalogs/ma-schulforschung-und-schulentwicklung-po2012.json";
import maSchulforschung2025 from "../../../../data/catalogs/ma-schulforschung-und-schulentwicklung-po2025.json";
import maSchulforschungTeilzeit2012 from "../../../../data/catalogs/ma-schulforschung-und-schulentwicklung-teilzeit-po2012.json";
import maSchulforschungTeilzeit2025 from "../../../../data/catalogs/ma-schulforschung-und-schulentwicklung-teilzeit-po2025.json";
import maSchulmanagement2021 from "../../../../data/catalogs/ma-schulmanagement-und-leadership-po2021.json";
import maSchulmanagement2025 from "../../../../data/catalogs/ma-schulmanagement-und-leadership-po2025.json";
import maSozialpaedagogik2022 from "../../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2022.json";
import maSozialpaedagogik2025 from "../../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2025.json";
import maSozialpaedagogikTeilzeit2025 from "../../../../data/catalogs/ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-teilzeit-po2025.json";
import mscAccounting from "../../../../data/catalogs/msc-accounting-and-finance-po2023.json";
import mscAdvancedBiochemistry from "../../../../data/catalogs/msc-advanced-biochemistry-po2026.json";
import mscBee from "../../../../data/catalogs/msc-biodiversity-ecology-and-evolution-po2024.json";
import mscBiochemistry2012 from "../../../../data/catalogs/msc-biochemistry-po2012.json";
import mscBioinformatik from "../../../../data/catalogs/msc-bioinformatik-po2021.json";
import mscCib from "../../../../data/catalogs/msc-cellular-and-immunological-biosciences-po2024.json";
import mscDataScience from "../../../../data/catalogs/msc-data-science-in-business-and-economics-po2023.json";
import mscEconomics from "../../../../data/catalogs/msc-economics-po2023.json";
import mscEconomicsFinance from "../../../../data/catalogs/msc-economics-and-finance-po2023.json";
import mscEbpp2022 from "../../../../data/catalogs/msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2022.json";
import mscEbpp2025 from "../../../../data/catalogs/msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025.json";
import mscEuropeanEconomics from "../../../../data/catalogs/msc-european-economics-po2023.json";
import mscEuropeanManagement from "../../../../data/catalogs/msc-european-management-po2023.json";
import mscGeneralManagement from "../../../../data/catalogs/msc-general-management-po2023.json";
import mscInformatik from "../../../../data/catalogs/msc-informatik-po2021.json";
import mscInternationalBusiness from "../../../../data/catalogs/msc-international-business-po2023.json";
import mscKlipp from "../../../../data/catalogs/msc-klinische-psychologie-und-psychotherapie-po2023.json";
import mscMachineLearning from "../../../../data/catalogs/msc-machine-learning-po2021.json";
import mscManagementEconomics from "../../../../data/catalogs/msc-management-and-economics-po2023.json";
import mscMib from "../../../../data/catalogs/msc-microbiology-and-infection-biology-po2024.json";
import mscPhysik from "../../../../data/catalogs/msc-physik-po2025.json";
import mscPsy2021 from "../../../../data/catalogs/msc-psychologie-po2021.json";
import mscPsy2024 from "../../../../data/catalogs/msc-psychologie-po2024.json";
import mscQds from "../../../../data/catalogs/msc-quantitative-data-science-methods-po2023.json";
import mscSchulpsychologie2021 from "../../../../data/catalogs/msc-schulpsychologie-po2021.json";
import mscSchulpsychologie2024 from "../../../../data/catalogs/msc-schulpsychologie-po2024.json";
import { programme, type Bundled } from "./entry";

export const MASTER: readonly Bundled[] = [
  programme("master", maBildungErziehung2025),
  programme("master", maBildungErziehung2017),
  programme("master", maComputerlinguistik),
  programme("master", maDeutscheLiteratur),
  programme("master", maEkw),
  programme("master", maEnglishLiteratures),
  programme("master", maErwachsenenbildung2025),
  programme("master", maErwachsenenbildung2012),
  programme("master", maSozialpaedagogik2025),
  programme("master", maSozialpaedagogik2022),
  programme("master", maSozialpaedagogikTeilzeit2025),
  programme("master", maLiteraturKulturtheorie),
  programme("master", maMedienwissenschaft2026),
  programme("master", maMedienwissenschaft2019),
  programme("master", maPeaceResearch),
  programme("master", maSchulforschung2025),
  programme("master", maSchulforschung2012),
  programme("master", maSchulforschungTeilzeit2025),
  programme("master", maSchulforschungTeilzeit2012),
  programme("master", maSchulmanagement2025),
  programme("master", maSchulmanagement2021),
  programme("master", mscAccounting),
  programme("master", mscAdvancedBiochemistry),
  // Renamed with PO 2026, which keeps its students under PO 2012 until 31.03.2030 (BT Advanced Biochemistry § 15 S. 3).
  programme("master", mscBiochemistry2012, "msc-advanced-biochemistry"),
  programme("master", mscBee),
  programme("master", mscBioinformatik),
  programme("master", mscCib),
  programme("master", mscDataScience),
  programme("master", mscEconomics),
  programme("master", mscEconomicsFinance),
  programme("master", mscEbpp2025),
  programme("master", mscEbpp2022),
  programme("master", mscEuropeanEconomics),
  programme("master", mscEuropeanManagement),
  programme("master", mscGeneralManagement),
  programme("master", mscInformatik),
  programme("master", mscInternationalBusiness),
  programme("master", mscMachineLearning),
  programme("master", mscManagementEconomics),
  programme("master", mscMib),
  programme("master", mscPhysik),
  programme("master", mscPsy2024),
  programme("master", mscPsy2021),
  programme("master", mscKlipp),
  programme("master", mscQds),
  programme("master", mscSchulpsychologie2024),
  programme("master", mscSchulpsychologie2021),
  programme("master", maPublicPolicy),
];
