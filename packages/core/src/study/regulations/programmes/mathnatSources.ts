/** The sources of the Mathematisch-Naturwissenschaftliche Fakultät's programme rules, as students cite them. */

/** The faculty's page of ordinances, one subpage per programme. */
const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
/** The Amtliche Bekanntmachungen of a year, where the university publishes every ordinance. */
const amtlBek = (year: number) =>
  `https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/${year}/`;

const ordinance = (doc: string, url: string) => ({ doc, kind: "ordinance" as const, url });

export const BRPO = ordinance("BRPO 2021", amtlBek(2021));
export const MRPO = ordinance("MRPO 2021", amtlBek(2021));

export const AT_PHYSIK_2013 = ordinance("AT Physik B.Sc. 2013", `${SATZUNGEN}physik-bsc/`);
export const BT_PHYSIK_2013 = ordinance("BT Physik B.Sc. 2013", `${SATZUNGEN}physik-bsc/`);
export const BT_PHYSIK_2022 = ordinance("BT Physik B.Sc. 2022", `${SATZUNGEN}physik-bsc/`);
export const AENDS_PHYSIK_2025 = ordinance("1. ÄndS BT Physik B.Sc. 2025", `${SATZUNGEN}physik-bsc/`);
export const BT_PHYSIK_MSC_2025 = ordinance("BT Physik M.Sc. 2025", `${SATZUNGEN}physik-msc/`);

export const AT_CHEMIE_2014 = ordinance("AT Chemie B.Sc. 2014", `${SATZUNGEN}chemie-bsc/`);
export const BT_CHEMIE_2014 = ordinance("BT Chemie B.Sc. 2014", `${SATZUNGEN}chemie-bsc/`);
export const BT_CHEMIE_2025 = ordinance("BT Chemie B.Sc. 2025", `${SATZUNGEN}chemie-bsc/`);

export const AT_CHEMIE_MSC_2012 = ordinance("AT Chemie M.Sc. 2012", `${SATZUNGEN}chemie-msc/`);
/** The faculty's page lacks the amendment; the department's has it. */
export const AENDS_CHEMIE_MSC_2016 = ordinance("1. ÄndS Chemie M.Sc. 2016", amtlBek(2016));
export const BT_CHEMIE_MSC_2012 = ordinance("BT Chemie M.Sc. 2012", `${SATZUNGEN}chemie-msc/`);
export const BT_CHEMIE_MSC_2025 = ordinance("BT Chemie M.Sc. 2025", `${SATZUNGEN}chemie-msc/`);

export const AT_NANO_BSC_2013 = ordinance("AT Nano-Science B.Sc. 2013", `${SATZUNGEN}nano-science-bsc/`);
export const BT_NANO_BSC_2018 = ordinance("BT Nano-Science B.Sc. 2018", `${SATZUNGEN}nano-science-bsc/`);
export const BT_NANO_BSC_2025 = ordinance("BT Nano-Science B.Sc. 2025", `${SATZUNGEN}nano-science-bsc/`);
export const AT_NANO_MSC_2014 = ordinance("AT Nano-Science M.Sc. 2014", `${SATZUNGEN}nano-science-msc/`);
/** The reading version with the amendments of 2016 and 2018; it prints no pages of the Amtliche Bekanntmachungen. */
export const BT_NANO_MSC_2014 = ordinance("BT Nano-Science M.Sc. 2014 (Lesefassung)", `${SATZUNGEN}nano-science-msc/`);
export const BT_NANO_MSC_2025 = ordinance("BT Nano-Science M.Sc. 2025", `${SATZUNGEN}nano-science-msc/`);

export const AT_BIOCHEMIE_2014 = ordinance("AT Biochemie B.Sc. 2014", `${SATZUNGEN}biochemie-bsc/`);
export const BT_BIOCHEMIE_2014 = ordinance("BT Biochemie B.Sc. 2014", `${SATZUNGEN}biochemie-bsc/`);
export const AT_BIOCHEMISTRY_2012 = ordinance("AT Biochemistry M.Sc. 2012", `${SATZUNGEN}biochemistry-msc/`);
export const BT_BIOCHEMISTRY_2012 = ordinance("BT Biochemistry M.Sc. 2012", `${SATZUNGEN}biochemistry-msc/`);
/** Published in AmtlBek 16/2026; the programme's page of ordinances still lists only PO 2012. */
export const BT_ADVANCED_BIOCHEMISTRY_2026 = ordinance("BT Advanced Biochemistry M.Sc. 2026", amtlBek(2026));
