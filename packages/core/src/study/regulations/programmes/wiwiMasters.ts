import type { StudyRules } from "../types";
import { WIWIMASTERSA } from "./wiwiMastersA";
import { WIWIMASTERSB } from "./wiwiMastersB";

export const WIWI_MASTER_RULES: readonly StudyRules[] = [...WIWIMASTERSA, ...WIWIMASTERSB];
