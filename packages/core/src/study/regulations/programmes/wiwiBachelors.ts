import type { StudyRules } from "../types";
import { WIWIBACHELORSA } from "./wiwiBachelorsA";
import { WIWIBACHELORSB } from "./wiwiBachelorsB";

export const WIWI_BACHELOR_RULES: readonly StudyRules[] = [...WIWIBACHELORSA, ...WIWIBACHELORSB];
