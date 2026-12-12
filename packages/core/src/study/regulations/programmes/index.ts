/**
 * The rules of every programme over the whole study, next to its catalog (same id), one file per department (or per group of its
 * programmes, so a file stays short). A department's programmes come in with their catalogs.
 */
import type { StudyRules } from "../types";
import { INFORMATIK_RULES } from "./informatik";
import { WIWI_BACHELOR_RULES } from "./wiwiBachelors";
import { WIWI_MASTER_RULES } from "./wiwiMasters";

export const PROGRAMME_RULES: readonly StudyRules[] = [...WIWI_BACHELOR_RULES, ...WIWI_MASTER_RULES, ...INFORMATIK_RULES];
