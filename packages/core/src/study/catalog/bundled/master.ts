/**
 * The Master programmes. One line each, by name, as the picker lists them; a new catalog of this degree goes here.
 */
import maComputerlinguistik from "../../../../data/catalogs/ma-computerlinguistik-po2013.json";
import maDeutscheLiteratur from "../../../../data/catalogs/ma-deutsche-literatur-po2022.json";
import maEkw from "../../../../data/catalogs/ma-empirische-kulturwissenschaft-po2024.json";
import maEnglishLiteratures from "../../../../data/catalogs/ma-english-literatures-and-cultures-po2021.json";
import maLiteraturKulturtheorie from "../../../../data/catalogs/ma-literatur-und-kulturtheorie-po2022.json";
import maMedienwissenschaft2019 from "../../../../data/catalogs/ma-medienwissenschaft-po2019.json";
import maMedienwissenschaft2026 from "../../../../data/catalogs/ma-medienwissenschaft-po2026.json";
import maPeaceResearch from "../../../../data/catalogs/ma-peace-research-and-international-relations-po2024.json";
import maPublicPolicy from "../../../../data/catalogs/ma-public-policy-and-social-change-po2022.json";
import mscAccounting from "../../../../data/catalogs/msc-accounting-and-finance-po2023.json";
import mscAdvancedBiochemistry from "../../../../data/catalogs/msc-advanced-biochemistry-po2026.json";
import mscBee from "../../../../data/catalogs/msc-biodiversity-ecology-and-evolution-po2024.json";
import mscBiochemistry2012 from "../../../../data/catalogs/msc-biochemistry-po2012.json";
import mscBioinformatik from "../../../../data/catalogs/msc-bioinformatik-po2021.json";
import mscBiomedicalTechnologies from "../../../../data/catalogs/msc-biomedical-technologies-po2024.json";
import mscCib from "../../../../data/catalogs/msc-cellular-and-immunological-biosciences-po2024.json";
import mscCmn from "../../../../data/catalogs/msc-cellular-and-molecular-neuroscience-po2023.json";
import mscCompNeuro from "../../../../data/catalogs/msc-computational-neuroscience-po2023.json";
import mscDataScience from "../../../../data/catalogs/msc-data-science-in-business-and-economics-po2023.json";
import mscEconomics from "../../../../data/catalogs/msc-economics-po2023.json";
import mscEconomicsFinance from "../../../../data/catalogs/msc-economics-and-finance-po2023.json";
import mscEuropeanEconomics from "../../../../data/catalogs/msc-european-economics-po2023.json";
import mscEuropeanManagement from "../../../../data/catalogs/msc-european-management-po2023.json";
import mscGeneralManagement from "../../../../data/catalogs/msc-general-management-po2023.json";
import mscHebammen from "../../../../data/catalogs/msc-hebammenwissenschaft-und-frauengesundheit-po2022.json";
import mscInformatik from "../../../../data/catalogs/msc-informatik-po2021.json";
import mscInternationalBusiness from "../../../../data/catalogs/msc-international-business-po2023.json";
import mscKlipp from "../../../../data/catalogs/msc-klinische-psychologie-und-psychotherapie-po2023.json";
import mscMachineLearning from "../../../../data/catalogs/msc-machine-learning-po2021.json";
import mscManagementEconomics from "../../../../data/catalogs/msc-management-and-economics-po2023.json";
import mscMib from "../../../../data/catalogs/msc-microbiology-and-infection-biology-po2024.json";
import mscMolMed from "../../../../data/catalogs/msc-molekulare-medizin-po2017.json";
import mscNeuralBehavioural from "../../../../data/catalogs/msc-neural-and-behavioural-sciences-po2023.json";
import mscNeurobiology from "../../../../data/catalogs/msc-neurobiology-po2024.json";
import mscPharmaceutical from "../../../../data/catalogs/msc-pharmaceutical-sciences-and-technologies-po2013.json";
import mscPhysik from "../../../../data/catalogs/msc-physik-po2025.json";
import mscPsy2021 from "../../../../data/catalogs/msc-psychologie-po2021.json";
import mscPsy2024 from "../../../../data/catalogs/msc-psychologie-po2024.json";
import mscQds from "../../../../data/catalogs/msc-quantitative-data-science-methods-po2023.json";
import { programme, type Bundled } from "./entry";

export const MASTER: readonly Bundled[] = [
  programme("master", maComputerlinguistik),
  programme("master", maDeutscheLiteratur),
  programme("master", maEkw),
  programme("master", maEnglishLiteratures),
  programme("master", maLiteraturKulturtheorie),
  programme("master", maMedienwissenschaft2026),
  programme("master", maMedienwissenschaft2019),
  programme("master", maPeaceResearch),
  programme("master", mscAccounting),
  programme("master", mscAdvancedBiochemistry),
  // Renamed with PO 2026, which keeps its students under PO 2012 until 31.03.2030 (BT Advanced Biochemistry § 15 S. 3).
  programme("master", mscBiochemistry2012, "msc-advanced-biochemistry"),
  programme("master", mscBee),
  programme("master", mscBioinformatik),
  programme("master", mscBiomedicalTechnologies),
  programme("master", mscCib),
  programme("master", mscCmn),
  programme("master", mscCompNeuro),
  programme("master", mscDataScience),
  programme("master", mscEconomics),
  programme("master", mscEconomicsFinance),
  programme("master", mscEuropeanEconomics),
  programme("master", mscEuropeanManagement),
  programme("master", mscGeneralManagement),
  programme("master", mscHebammen),
  programme("master", mscInformatik),
  programme("master", mscInternationalBusiness),
  programme("master", mscMachineLearning),
  programme("master", mscManagementEconomics),
  programme("master", mscMib),
  programme("master", mscMolMed),
  programme("master", mscNeuralBehavioural),
  programme("master", mscNeurobiology),
  programme("master", mscPharmaceutical),
  programme("master", mscPhysik),
  programme("master", mscPsy2024),
  programme("master", mscPsy2021),
  programme("master", mscKlipp),
  programme("master", mscQds),
  programme("master", maPublicPolicy),
];
