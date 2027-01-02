/**
 * A grade on its scale (`GradeScale`), as every screen writes it: German grades as `format.ts` does ("Note 2,3", "1,76"), juristische
 * Punkte with their word ("11 Punkte", "9,25 Punkte"), decimals only where there are some.
 */
import type { GradeScale } from "@studium-autopilot/core";
import { averageGrade, decimal, freeGrade, grade, plural } from "./format";

/** Juristische Punkte as written, decimals only where there are some: "11", "9,25", "9,5". */
const points = (value: number) => decimal(value, 2);
const pointsWord = (value: number) => plural(value, "Punkt", "Punkte");

/** A grade with the decimals its scale writes it with: "2,3"; a Z2's "1,83" and the mean of two examiners "2,15" in full, never rounded. */
const asStep = (value: number, scale: GradeScale) =>
  scale.kind !== "points" && (scale.twoDecimals || scale.steps.includes(value)) ? freeGrade(value) : grade(value);

/** A module's grade on its own (`moduleScale`): "Note 2,3", or "11 Punkte", "9,25 Punkte". */
export function markLabel(value: number, scale: GradeScale): string {
  return scale.kind === "points" ? `${points(value)} ${pointsWord(value)}` : `Note ${asStep(value, scale)}`;
}

/** A module's grade where its place names it (a plan cell, an exam row): "2,3", or "11 P.". */
export function markValue(value: number, scale: GradeScale): string {
  return scale.kind === "points" ? `${points(value)} P.` : asStep(value, scale);
}

/** A grade the student typed (the Zielnote, a recognised grade) on its scale: "2,0", "1,85"; "12 Punkte", "9,5 Punkte". */
export function typedGrade(value: number, scale: GradeScale): string {
  return scale.kind === "points" ? `${points(value)} ${pointsWord(value)}` : freeGrade(value);
}

/** A typed grade as the input field shows it, without the word: "2,0"; points "12", "9,5". */
export function gradeDraft(value: number, scale: GradeScale): string {
  return scale.kind === "points" ? points(value) : freeGrade(value);
}

/** The Zielnote field's example and its line when the text isn't a target on the scale. */
export function targetHint(scale: GradeScale): { example: string; problem: string } {
  return scale.kind === "points"
    ? { example: "z. B. 9,5", problem: `Punkte von ${scale.passedFrom} bis ${scale.max}.` }
    : { example: "z. B. 2,0", problem: "Eine Note von 1,0 bis 4,0." };
}

/** An average on its scale, cut (`averageGrade`): "1,76"; on the points scale with its word, "10,33 Punkte". */
export function averageOn(value: number, scale: GradeScale, decimals: number = scale.decimals): string {
  return scale.kind === "points" ? `${averageGrade(value, decimals)} Punkte` : averageGrade(value, decimals);
}
