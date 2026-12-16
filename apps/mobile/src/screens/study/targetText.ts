import type { GradeScale, PartRole, ProgrammeCatalog, TargetOutlook } from "@studium-autopilot/core";
import { count } from "../../ui/format";
import { averageOn } from "../../ui/gradeText";
import { PART_SLOT_LABEL } from "../settings/profileChoices";

const OUTLOOK: Readonly<Record<Exclude<TargetOutlook["kind"], "needs" | "done" | "unreachable">, string>> = {
  none: "Ab der ersten Note steht hier der nötige Schnitt",
  safe: "Sicher: Bestehen reicht",
};

/** Where the degree has no Gesamtnote (`OverallGrade.mixedScales`), the Zielnote has nothing to measure. */
export const NO_OUTLOOK = "Ohne Gesamtnote kein nötiger Schnitt";

/** The Zielnote row's line in Einstellungen, as Studium answers it: none in a degree with a Fachnote in Punkten. */
export function targetRowDetail(catalog: Pick<ProgrammeCatalog, "composition">): string {
  return catalog.composition?.parts.some((part) => part.scale) ? NO_OUTLOOK : "Studium zeigt, welcher Schnitt dafür nötig ist";
}

function sentence(outlook: TargetOutlook, scale: GradeScale): string {
  if (outlook.kind === "needs") return `Im Schnitt ${averageOn(outlook.average, scale)} in den übrigen Modulen nötig`;
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
  if (outlook.kind === "unreachable") {
    return scale.kind === "points" ? `Nicht mehr erreichbar, auch nicht mit lauter ${count(scale.max, "Punkt", "Punkten")}` : "Nicht mehr erreichbar, auch nicht mit lauter 1,0";
  }
  return OUTLOOK[outlook.kind];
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
