/**
 * The rules of every programme over the whole study, next to its catalog (same id), one file per department (or per group of its
 * programmes, so a file stays short). A department's programmes come in with their catalogs.
 */
import type { StudyRules } from "../types";
import { AMERICAN_STUDIES_RULES } from "./americanStudies";
import { ANGLISTIK_RULES } from "./anglistik";
import { ANGLISTIK_AMERIKANISTIK_RULES } from "./anglistikAmerikanistik";
import { BIOCHEMIE_RULES } from "./biochemie";
import { BILDUNGSWISSENSCHAFTEN_RULES } from "./bildungswissenschaften";
import { BIOLOGIE_RULES } from "./biologie";
import { CHEMIE_RULES } from "./chemie";
import { DEUTSCH_OLD_RULES } from "./deutschOld";
import { DEUTSCH_RULES } from "./deutsch";
import { EKW_RULES } from "./ekw";
import { EKW_PART_RULES } from "./ekwParts";
import { ENGLISCH_LEHRAMT_RULES } from "./englischLehramt";
import { ENGLISH_AMERICAN_STUDIES_RULES } from "./englishAmericanStudies";
import { ERZIEHUNGSWISSENSCHAFT_RULES } from "./erziehungswissenschaft";
import { ERZIEHUNGSWISSENSCHAFT_NF_RULES } from "./erziehungswissenschaftNebenfach";
import { ETHNOLOGIE_RULES } from "./ethnologie";
import { EVTHEOL_RULES } from "./evtheol";
import { GEOGRAPHIE_RULES } from "./geographie";
import { GERMANISTIK_RULES } from "./germanistik";
import { GESCHICHTE_RULES } from "./geschichte";
import { GESCHICHTE_MASTER_RULES } from "./geschichteMaster";
import { INFORMATIK_RULES } from "./informatik";
import { INTERNATIONALE_LITERATUREN_RULES } from "./internationaleLiteraturen";
import { JURA_RULES } from "./jura";
import { KOREANISTIK_RULES } from "./koreanistik";
import { KUNSTGESCHICHTE_RULES } from "./kunstgeschichte";
import { MATHEMATIK_RULES } from "./mathematik";
import { MEDIENWISSENSCHAFT_RULES } from "./medienwissenschaft";
import { MEDIENWISSENSCHAFT_BACHELOR_RULES } from "./medienwissenschaftBachelor";
import { NEUPHILOLOGIE_RULES } from "./neuphilologie";
import { NEUPHILOLOGIE_MASTER_RULES } from "./neuphilologieMaster";
import { PHILOSOPHIE_RULES } from "./philosophie";
import { PHILOSOPHIE_MASTER_RULES } from "./philosophieMaster";
import { PHYSIK_RULES } from "./physik";
import { POLITIKWISSENSCHAFT_RULES } from "./politikwissenschaft";
import { POLITIKWISSENSCHAFT_ALT_RULES } from "./politikwissenschaftAlt";
import { POLITIKWISSENSCHAFT_PART_RULES } from "./politikwissenschaftParts";
import { PSYCHOLOGIE_RULES } from "./psychologie";
import { RHETORIK_RULES } from "./rhetorik";
import { RHETORIK_MASTER_RULES } from "./rhetorikMaster";
import { ROMANISTIK_RULES } from "./romanistik";
import { SOZIOLOGIE_RULES } from "./soziologie";
import { SPORTWISSENSCHAFT_RULES } from "./sportwissenschaft";
import { SPORTWISSENSCHAFT_BACHELOR_RULES } from "./sportwissenschaftBachelor";
import { SPRACHWISSENSCHAFT_RULES } from "./sprachwissenschaft";
import { UFG_RULES } from "./ufg";
import { WIWI_BACHELOR_RULES } from "./wiwiBachelors";
import { WIWI_MASTER_RULES } from "./wiwiMasters";

export const PROGRAMME_RULES: readonly StudyRules[] = [
  ...WIWI_BACHELOR_RULES,
  ...WIWI_MASTER_RULES,
  ...GERMANISTIK_RULES,
  ...ANGLISTIK_RULES,
  ...AMERICAN_STUDIES_RULES,
  ...NEUPHILOLOGIE_RULES,
  ...NEUPHILOLOGIE_MASTER_RULES,
  ...MEDIENWISSENSCHAFT_RULES,
  ...SPRACHWISSENSCHAFT_RULES,
  ...DEUTSCH_OLD_RULES,
  ...DEUTSCH_RULES,
  ...INTERNATIONALE_LITERATUREN_RULES,
  ...RHETORIK_RULES,
  ...RHETORIK_MASTER_RULES,
  ...PSYCHOLOGIE_RULES,
  ...INFORMATIK_RULES,
  ...ERZIEHUNGSWISSENSCHAFT_RULES,
  ...ERZIEHUNGSWISSENSCHAFT_NF_RULES,
  ...ETHNOLOGIE_RULES,
  ...KOREANISTIK_RULES,
  ...POLITIKWISSENSCHAFT_RULES,
  ...POLITIKWISSENSCHAFT_PART_RULES,
  ...POLITIKWISSENSCHAFT_ALT_RULES,
  ...EKW_RULES,
  ...EKW_PART_RULES,
  ...PHYSIK_RULES,
  ...CHEMIE_RULES,
  ...BIOCHEMIE_RULES,
  ...BIOLOGIE_RULES,
  ...GEOGRAPHIE_RULES,
  ...ANGLISTIK_AMERIKANISTIK_RULES,
  ...BILDUNGSWISSENSCHAFTEN_RULES,
  ...ENGLISCH_LEHRAMT_RULES,
  ...ENGLISH_AMERICAN_STUDIES_RULES,
  ...EVTHEOL_RULES,
  ...GESCHICHTE_RULES,
  ...GESCHICHTE_MASTER_RULES,
  ...JURA_RULES,
  ...KUNSTGESCHICHTE_RULES,
  ...MATHEMATIK_RULES,
  ...MEDIENWISSENSCHAFT_BACHELOR_RULES,
  ...PHILOSOPHIE_RULES,
  ...PHILOSOPHIE_MASTER_RULES,
  ...ROMANISTIK_RULES,
  ...SOZIOLOGIE_RULES,
  ...SPORTWISSENSCHAFT_RULES,
  ...SPORTWISSENSCHAFT_BACHELOR_RULES,
  ...UFG_RULES,
];
