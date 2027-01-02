import {
  isGradeCompatible,
  isPoints,
  parseDecimalGrade,
  parseGrade,
  targetOn,
  type GradeScale,
  type PartRole,
  type PointsScale,
  type ProgrammeCatalog,
  type TargetOutlook,
} from "@studium-autopilot/core";
export { isGradeCompatible };
import { averageOn, count, targetHint, typedGrade } from "../../ui/text";
import { PART_SLOT_LABEL } from "../settings/profileChoices";

/** Where the degree has no Gesamtnote (`OverallGrade.mixedScales`), the Zielnote has nothing to measure. */
export const NO_OUTLOOK = "Ohne Gesamtnote kein nötiger Schnitt";

/** The Zielnote row's line in Einstellungen, as Studium answers it: none in a degree with a Fachnote in Punkten. */
export function targetRowDetail(catalog: Pick<ProgrammeCatalog, "composition">): string {
  return catalog.composition?.parts.some((part) => part.scale)
    ? NO_OUTLOOK
    : "Studium zeigt, welcher Schnitt dafür nötig ist";
}

function sentence(outlook: TargetOutlook, scale: GradeScale): string {
  if (outlook.kind === "needs") return `Im Schnitt ${averageOn(outlook.average, scale)} in den übrigen Modulen nötig`;
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
  if (outlook.kind === "unreachable") {
    return scale.kind === "points"
      ? `Nicht mehr erreichbar, auch nicht mit lauter ${count(scale.max, "Punkt", "Punkten")}`
      : "Nicht mehr erreichbar, auch nicht mit lauter 1,0";
  }
  return outlook.kind === "safe" ? "Sicher: Bestehen reicht" : "Ab der ersten Note steht hier der nötige Schnitt";
}

/**
 * What the Zielnote needs, as the Gesamtnote card and its row say it. `targetOutlook` counts only the parts the app has catalogs
 * for, so while a part is missing (`composition.missing`) every conclusion is said for them alone: the missing part's grades may
 * still move the degree's Gesamtnote either way (CodeRabbit, #71).
 */
export function outlookText(outlook: TargetOutlook, scale: GradeScale, missing: readonly PartRole[] = []): string {
  const text = sentence(outlook, scale);
  if (outlook.kind === "none" || missing.length === 0) return text;
  const without = [...new Set(missing)].map((role) => PART_SLOT_LABEL[role]).join(" und ");
  const lowered = `${text.charAt(0).toLowerCase()}${text.slice(1)}`.replace(": ", ", ");
  return `Ohne ${without} gerechnet: ${lowered}`;
}

export type GradedModuleStatus = "passed" | "failed" | "recognised";

const MODULE_GRADE_FIELD = {
  passed: {
    label: "Note",
    example: "z. B. 2,3",
    problem: "Nur Noten wie 1,0 · 1,3 · 1,7 … 4,0.",
    mismatch: "Für bestanden eine Note von 1,0 bis 4,0.",
  },
  failed: {
    label: "Note",
    example: "z. B. 5,0",
    problem: "Für nicht bestanden nur 5,0.",
    mismatch: "Für nicht bestanden nur 5,0.",
  },
  recognised: {
    label: "Anerkannte Note (leer: bestanden)",
    example: "z. B. 2,4",
    problem: "Eine Note von 1,0 bis 4,0, z. B. 2,4.",
    mismatch: "Eine Note von 1,0 bis 4,0, z. B. 2,4.",
  },
} as const;

/** On a scale that keeps the mean of two examiners (`twoDecimals`), a grade isn't bound to the steps. */
const MEAN_GRADE_FIELD = {
  ...MODULE_GRADE_FIELD,
  passed: {
    label: "Note",
    example: "z. B. 2,3 oder 2,15",
    problem: "Eine Note von 1,0 bis 4,0 mit höchstens zwei Nachkommastellen.",
    mismatch: "Für bestanden eine Note von 1,0 bis 4,0.",
  },
  failed: {
    label: "Note",
    example: "z. B. 5,0",
    problem: "Für nicht bestanden eine Note über 4,0 bis 5,0.",
    mismatch: "Für nicht bestanden eine Note über 4,0 bis 5,0.",
  },
} as const;

const modulePointsField = (scale: PointsScale) => ({
  passed: {
    label: "Punkte",
    example: "z. B. 11 oder 9,25",
    problem: `Punkte von ${scale.passedFrom} bis ${scale.max}, höchstens zwei Nachkommastellen.`,
    mismatch: `Für bestanden Punkte von ${scale.passedFrom} bis ${scale.max}.`,
  },
  failed: {
    label: "Punkte",
    example: "z. B. 3",
    problem: `Für nicht bestanden Punkte unter ${scale.passedFrom}, höchstens zwei Nachkommastellen.`,
    mismatch: `Für nicht bestanden Punkte unter ${scale.passedFrom}.`,
  },
  recognised: {
    label: "Anerkannte Punkte (leer: bestanden)",
    example: "z. B. 9,5",
    problem: `Punkte von ${scale.passedFrom} bis ${scale.max}, z. B. 9,5.`,
    mismatch: `Punkte von ${scale.passedFrom} bis ${scale.max}, z. B. 9,5.`,
  },
});

/** Label, placeholder example and validation messages for a module grade input on `scale` and `status`. */
export function moduleGradeField(
  status: GradedModuleStatus,
  scale: GradeScale,
): { label: string; example: string; problem: string; mismatch: string } {
  return (isPoints(scale) ? modulePointsField(scale) : scale.twoDecimals ? MEAN_GRADE_FIELD : MODULE_GRADE_FIELD)[
    status
  ];
}

export type ValidatedModuleGrade =
  | { kind: "empty" }
  | { kind: "grade"; value: number }
  | { kind: "invalid"; problem: string };

/** Parses and validates a module's grade text against both `scale` and `status` (`passed`, `failed`, `recognised`). */
export function validateModuleGrade(text: string, status: GradedModuleStatus, scale: GradeScale): ValidatedModuleGrade {
  const words = moduleGradeField(status, scale);
  const parsed = status === "recognised" ? parseDecimalGrade(text, scale) : parseGrade(text, scale);
  if (parsed.kind === "empty") return parsed;
  if (parsed.kind === "invalid") return { kind: "invalid", problem: words.problem };
  const passed = targetOn(scale, parsed.value) !== undefined;
  if (status === "passed" && !passed) return { kind: "invalid", problem: words.mismatch };
  if (status === "failed" && passed) return { kind: "invalid", problem: words.mismatch };
  return parsed;
}

/** Scale-aware label for an own course's grade row ("Note 1,7" or "11 Punkte"). */
export function ownCourseGradeText(grade: number, scale: GradeScale): string {
  return scale.kind === "points" ? typedGrade(grade, scale) : `Note ${typedGrade(grade, scale)}`;
}

/** Scale-aware field label, placeholder and problem line for the own-course grade input. */
export function ownCourseGradeField(scale: GradeScale): { label: string; example: string; problem: string } {
  const hint = targetHint(scale);
  return {
    label: scale.kind === "points" ? "Punkte (leer: unbenotet)" : "Note (leer: unbenotet)",
    example: hint.example,
    problem: hint.problem,
  };
}
