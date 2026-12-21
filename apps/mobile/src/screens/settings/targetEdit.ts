import type { GradeInput } from "@studium-autopilot/core";

/**
 * What saving the Zielnote sheet writes: the typed grade, or none for an empty field, and only where it differs from what the
 * sheet showed when it opened. A Zielnote off the degree's scale (`targetOn`: typed while the student studied a programme on the
 * other) shows as empty, so saving the sheet untouched leaves it stored rather than removing it and syncing that to every device,
 * also where a programme synced in while the sheet is open brings it back on the scale.
 */
export function targetEdit(shown: number | undefined, typed: GradeInput): { value: number | undefined } | null {
  if (typed.kind === "invalid") return null;
  const value = typed.kind === "grade" ? typed.value : undefined;
  return value === shown ? null : { value };
}
