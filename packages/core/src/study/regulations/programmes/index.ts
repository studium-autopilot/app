/**
 * The rules of every programme over the whole study, next to its catalog (same id), one file per department (or per group of its
 * programmes, so a file stays short). A department's programmes come in with their catalogs.
 */
import type { StudyRules } from "../types";
import { ANGLISTIK_RULES } from "./anglistik";
import { BIOCHEMIE_RULES } from "./biochemie";
import { BIOLOGIE_RULES } from "./biologie";
import { CHEMIE_RULES } from "./chemie";
import { EKW_RULES } from "./ekw";
import { ERZIEHUNGSWISSENSCHAFT_RULES } from "./erziehungswissenschaft";
import { ERZIEHUNGSWISSENSCHAFT_NF_RULES } from "./erziehungswissenschaftNebenfach";
import { ETHNOLOGIE_RULES } from "./ethnologie";
import { GEOGRAPHIE_RULES } from "./geographie";
import { GERMANISTIK_RULES } from "./germanistik";
import { INFORMATIK_RULES } from "./informatik";
import { KOREANISTIK_RULES } from "./koreanistik";
import { MEDIENWISSENSCHAFT_RULES } from "./medienwissenschaft";
import { NEUPHILOLOGIE_RULES } from "./neuphilologie";
import { PHYSIK_RULES } from "./physik";
import { POLITIKWISSENSCHAFT_RULES } from "./politikwissenschaft";
import { PSYCHOLOGIE_RULES } from "./psychologie";
import { SPRACHWISSENSCHAFT_RULES } from "./sprachwissenschaft";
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
  ...PSYCHOLOGIE_RULES,
  ...INFORMATIK_RULES,
  ...ERZIEHUNGSWISSENSCHAFT_RULES,
  ...ERZIEHUNGSWISSENSCHAFT_NF_RULES,
  ...ETHNOLOGIE_RULES,
  ...KOREANISTIK_RULES,
  ...POLITIKWISSENSCHAFT_RULES,
  ...EKW_RULES,
  ...PHYSIK_RULES,
  ...CHEMIE_RULES,
  ...BIOCHEMIE_RULES,
  ...BIOLOGIE_RULES,
  ...GEOGRAPHIE_RULES,
];
