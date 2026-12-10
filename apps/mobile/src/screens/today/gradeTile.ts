import type { OverallGrade } from "@studium-autopilot/core";
import { averageGrade, count, freeGrade } from "../../ui/format";

export interface GradeTile {
  /** The grade, or the state in words while there is none. */
  value: string;
  /** No grade yet: the value is words, set smaller than a number. */
  words: boolean;
  sub?: string;
}

/**
 * Heute's Gesamtnote tile. Without a grade yet (a first semester) it says so, "noch keine Note", instead of a lone "–" that left
 * a fifth of the tile row empty (Philip's iPad, 12.11.; Obsidian's tile said "noch keine Noten eingetragen"); under it the
 * passed modules still without their grade, else the target grade. The same on the iPad and the iPhone.
 */
export function gradeTile(grade: OverallGrade, target: number | null): GradeTile {
  const goal = target !== null ? `Zielnote ${freeGrade(target)}` : undefined;
  if (grade.grade !== null) return { value: averageGrade(grade.grade), words: false, ...(goal ? { sub: goal } : {}) };
  const missing = grade.missing.length ? count(grade.missing.length, "Note fehlt", "Noten fehlen") : goal;
  return { value: "noch keine Note", words: true, ...(missing ? { sub: missing } : {}) };
}
