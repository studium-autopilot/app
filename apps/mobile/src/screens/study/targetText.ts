import type { PartRole, TargetOutlook } from "@studium-autopilot/core";
import { averageGrade } from "../../ui/format";
import { PART_SLOT_LABEL } from "../settings/profileChoices";

const OUTLOOK: Readonly<Record<Exclude<TargetOutlook["kind"], "needs" | "done">, string>> = {
  none: "Ab der ersten Note steht hier der nötige Schnitt",
  safe: "Sicher: Bestehen reicht",
  unreachable: "Nicht mehr erreichbar, auch nicht mit lauter 1,0",
};

function sentence(outlook: TargetOutlook, decimals: number): string {
  if (outlook.kind === "needs") return `Im Schnitt ${averageGrade(outlook.average, decimals)} in den übrigen Modulen nötig`;
  if (outlook.kind === "done") return outlook.reached ? "Erreicht" : "Nicht erreicht";
  return OUTLOOK[outlook.kind];
}

/**
 * What the Zielnote needs, as the Gesamtnote card and its row say it. `targetOutlook` counts only the parts the app has catalogs
 * for, so while a part is missing (`composition.missing`) every conclusion is said for them alone: the missing part's grades may
 * still move the degree's Gesamtnote either way (CodeRabbit, #71).
 */
export function outlookText(outlook: TargetOutlook, decimals: number, missing: readonly PartRole[] = []): string {
  const text = sentence(outlook, decimals);
  if (outlook.kind === "none" || missing.length === 0) return text;
  const without = [...new Set(missing)].map((role) => PART_SLOT_LABEL[role]).join(" und ");
  const lowered = `${text.charAt(0).toLowerCase()}${text.slice(1)}`.replace(": ", ", ");
  return `Ohne ${without} gerechnet: ${lowered}`;
}
