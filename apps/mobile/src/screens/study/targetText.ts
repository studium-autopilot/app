import type { GradeScale, PartRole, TargetOutlook } from "@studium-autopilot/core";
import { averageOn } from "../../ui/gradeText";
import { PART_SLOT_LABEL } from "../settings/profileChoices";
import type { GradePart } from "./studyModel";

const OUTLOOK: Readonly<Record<Exclude<TargetOutlook["kind"], "needs" | "done" | "unreachable">, string>> = {
  none: "Ab der ersten Note steht hier der nötige Schnitt",
  safe: "Sicher: Bestehen reicht",
  // Parts on two scales (a Nebenfach in Punkten): one mean exists only once one of them is graded.
  mixed: "Der nötige Schnitt steht hier, sobald ein Fach fertig benotet ist",
};

/** On the degree's scale, or, where the outlook names a part on its own scale, on that part's. */
function sentence(outlook: TargetOutlook, scale: GradeScale, parts: readonly GradePart[]): string {
  if (outlook.kind === "needs") {
    const part = outlook.part === undefined ? undefined : parts[outlook.part];
    if (part?.own) return `Im Schnitt ${averageOn(outlook.average, part.own.scale)} in den übrigen Modulen von ${part.name} nötig`;
    return `Im Schnitt ${averageOn(outlook.average, scale)} in den übrigen Modulen nötig`;
  }
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
  if (outlook.kind === "unreachable") {
    if (scale.kind === "points") return `Nicht mehr erreichbar, auch nicht mit lauter ${scale.max} Punkten`;
    // With a part in Punkten no single best grade stands for every open module.
    return parts.some((part) => part.own) ? "Nicht mehr erreichbar" : "Nicht mehr erreichbar, auch nicht mit lauter 1,0";
  }
  return OUTLOOK[outlook.kind];
}

/**
 * What the Zielnote needs, as the Gesamtnote card and its row say it. `targetOutlook` counts only the parts the app has catalogs
 * for, so while a part is missing (`composition.missing`) every conclusion is said for them alone: the missing part's grades may
 * still move the degree's Gesamtnote either way (CodeRabbit, #71).
 */
export function outlookText(outlook: TargetOutlook, scale: GradeScale, missing: readonly PartRole[] = [], parts: readonly GradePart[] = []): string {
  const text = sentence(outlook, scale, parts);
  if (outlook.kind === "none" || missing.length === 0) return text;
  const without = [...new Set(missing)].map((role) => PART_SLOT_LABEL[role]).join(" und ");
  const lowered = `${text.charAt(0).toLowerCase()}${text.slice(1)}`.replace(": ", ", ");
  return `Ohne ${without} gerechnet: ${lowered}`;
}
