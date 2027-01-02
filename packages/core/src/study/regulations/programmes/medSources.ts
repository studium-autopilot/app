/** The sources of the Medizinische Fakultät's programme rules and of Pharmaceutical Sciences and Technologies, as students cite them. */

/** The Amtliche Bekanntmachungen of a year, where the university publishes every ordinance. */
const amtlBek = (year: number) =>
  `https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/${year}/`;
const PST =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/pharmaceutical-science-and-technologies-msc/";

const ordinance = (doc: string, url: string) => ({ doc, kind: "ordinance" as const, url });

export const AT_MOLMED_BSC_2017 = ordinance("AT Molekulare Medizin B.Sc. 2017", amtlBek(2017));
export const BT_MOLMED_BSC_2017 = ordinance("BT Molekulare Medizin B.Sc. 2017", amtlBek(2017));
export const BT_MOLMED_BSC_2023 = ordinance("BT Molekulare Medizin B.Sc. 2023", amtlBek(2023));
export const AT_MOLMED_MSC_2017 = ordinance("AT Molekulare Medizin M.Sc. 2017", amtlBek(2017));
export const BT_MOLMED_MSC_2017 = ordinance("BT Molekulare Medizin M.Sc. 2017", amtlBek(2017));

export const BT_BMT_2024 = ordinance("BT Biomedical Technologies 2024", amtlBek(2023));

export const BT_CM_2023 = ordinance("BT Cellular and Molecular Neuroscience 2023", amtlBek(2023));
export const BT_CN_2023 = ordinance("BT Computational Neuroscience 2023", amtlBek(2023));
export const BT_NB_2023 = ordinance("BT Neural and Behavioural Sciences 2023", amtlBek(2023));

export const AT_HEB_2024 = ordinance("AT Hebammenwissenschaft B.Sc. 2024", amtlBek(2024));
export const BT_HEB_2024 = ordinance("BT Hebammenwissenschaft B.Sc. 2024", amtlBek(2024));
export const AT_HEB_2020 = ordinance("AT Hebammenwissenschaft B.Sc. 2020", amtlBek(2021));
export const BT_HEB_2020 = ordinance("BT Hebammenwissenschaft B.Sc. 2020", amtlBek(2021));
export const BT_HWFG_2022 = ordinance("BT Hebammenwissenschaft und Frauengesundheit 2022", amtlBek(2022));

/** The reading versions with the amendments of 2019; they count their own pages, not the Amtliche Bekanntmachungen's. */
export const AT_PST_2019 = ordinance("AT Pharmaceutical Sciences and Technologies (Lesefassung 2019)", PST);
export const BT_PST_2019 = ordinance("BT Pharmaceutical Sciences and Technologies (Lesefassung 2019)", PST);
