/**
 * The rules of every programme over the whole study, next to its catalog (same id), one file per department (or per group of its
 * programmes, so a file stays short). A department's programmes come in with their catalogs.
 */
import type { StudyRules } from "../types";
import { ANGLISTIK_RULES } from "./anglistik";
import { ANGLISTIK_AMERIKANISTIK_RULES } from "./anglistikAmerikanistik";
import { ARCHAEOLOGICAL_SCIENCES_RULES } from "./archaeologicalSciences";
import { BIOCHEMIE_RULES } from "./biochemie";
import { BILDUNGSWISSENSCHAFTEN_RULES } from "./bildungswissenschaften";
import { BIOLOGIE_RULES } from "./biologie";
import { BIOLOGIE_2012_RULES } from "./biologie2012";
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
import { INFORMATIK_RULES } from "./informatik";
import { INFORMATIK_LEHRAMT_RULES } from "./informatikLehramt";
import { INTERNATIONALE_LITERATUREN_RULES } from "./internationaleLiteraturen";
import { ISLAMISCHE_RELIGIONSLEHRE_RULES } from "./islamischeReligionslehre";
import { JURA_RULES } from "./jura";
import { KATHOLISCHE_THEOLOGIE_RULES } from "./katholischeTheologie";
import { KLASSISCHE_ARCHAEOLOGIE_RULES } from "./klassischeArchaeologie";
import { KOREANISTIK_RULES } from "./koreanistik";
import { KUNSTGESCHICHTE_RULES } from "./kunstgeschichte";
import { LATEIN_RULES } from "./latein";
import { MATHEMATIK_RULES } from "./mathematik";
import { MEDIENWISSENSCHAFT_RULES } from "./medienwissenschaft";
import { MEDIENWISSENSCHAFT_BACHELOR_RULES } from "./medienwissenschaftBachelor";
import { MUSIKWISSENSCHAFT_RULES } from "./musikwissenschaft";
import { NEUPHILOLOGIE_RULES } from "./neuphilologie";
import { NWT_RULES } from "./nwt";
import { PHILOSOPHIE_RULES } from "./philosophie";
import { PHYSIK_RULES } from "./physik";
import { POLITIKWISSENSCHAFT_RULES } from "./politikwissenschaft";
import { POLITIKWISSENSCHAFT_ALT_RULES } from "./politikwissenschaftAlt";
import { POLITIKWISSENSCHAFT_PART_RULES } from "./politikwissenschaftParts";
import { PSYCHOLOGIE_RULES } from "./psychologie";
import { RHETORIK_RULES } from "./rhetorik";
import { ROMANISTIK_RULES } from "./romanistik";
import { SOCIAL_SCIENCES_MASTER_RULES } from "./socialSciencesMasters";
import { SOZIOLOGIE_RULES } from "./soziologie";
import { SPORT_MASTER_RULES } from "./sportMasters";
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
  ...NEUPHILOLOGIE_RULES,
  ...MEDIENWISSENSCHAFT_RULES,
  ...SPRACHWISSENSCHAFT_RULES,
  ...DEUTSCH_OLD_RULES,
  ...DEUTSCH_RULES,
  ...INTERNATIONALE_LITERATUREN_RULES,
  ...RHETORIK_RULES,
  ...PSYCHOLOGIE_RULES,
  ...INFORMATIK_RULES,
  ...INFORMATIK_LEHRAMT_RULES,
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
  ...NWT_RULES,
  ...CHEMIE_RULES,
  ...BIOCHEMIE_RULES,
  ...BIOLOGIE_RULES,
  ...BIOLOGIE_2012_RULES,
  ...ARCHAEOLOGICAL_SCIENCES_RULES,
  ...GEOGRAPHIE_RULES,
  ...ANGLISTIK_AMERIKANISTIK_RULES,
  ...BILDUNGSWISSENSCHAFTEN_RULES,
  ...ENGLISCH_LEHRAMT_RULES,
  ...ENGLISH_AMERICAN_STUDIES_RULES,
  ...EVTHEOL_RULES,
  ...GESCHICHTE_RULES,
  ...ISLAMISCHE_RELIGIONSLEHRE_RULES,
  ...JURA_RULES,
  ...KATHOLISCHE_THEOLOGIE_RULES,
  ...KLASSISCHE_ARCHAEOLOGIE_RULES,
  ...KUNSTGESCHICHTE_RULES,
  ...LATEIN_RULES,
  ...MATHEMATIK_RULES,
  ...MEDIENWISSENSCHAFT_BACHELOR_RULES,
  ...MUSIKWISSENSCHAFT_RULES,
  ...PHILOSOPHIE_RULES,
  ...ROMANISTIK_RULES,
  ...SOZIOLOGIE_RULES,
  ...SOCIAL_SCIENCES_MASTER_RULES,
  ...SPORTWISSENSCHAFT_RULES,
  ...SPORTWISSENSCHAFT_BACHELOR_RULES,
  ...SPORT_MASTER_RULES,
  ...UFG_RULES,
];
