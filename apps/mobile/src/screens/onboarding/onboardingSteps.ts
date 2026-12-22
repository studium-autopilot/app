import { parseSemesterName, type SemesterName, type SourceGroup } from "@studium-autopilot/core";
import type { ObsidianAnswers } from "./obsidianLink";

/**
 * The first start as a sequence of screens, one decision each (Philip, 11.11.: "a real onboarding, consisting of several
 * screens"). A short welcome, then the steps that apply: the degree's second part only after a programme that heads a degree made
 * of parts (the Nebenfach after a Hauptfach, the second Lehramt subject), the Prüfungsordnung only where the study start leaves
 * two, the Variante only for a programme with several, the groups only once
 * the central data brought them (offline the step stays away; Einstellungen › Quellen und Interessen has them later). "Über
 * dich" asks the Vorname for Heute's greeting and the Zielnote, both optional, as Obsidian's Einrichtung did.
 */
export type OnboardingStep =
  | "welcome"
  | "programme"
  | "part"
  | "start"
  | "po"
  | "track"
  | "about"
  | "interests"
  | "storage"
  | "login";

const ORDER: readonly OnboardingStep[] = [
  "welcome",
  "programme",
  "part",
  "start",
  "po",
  "track",
  "about",
  "interests",
  "storage",
  "login",
];

/**
 * Groups offered in the onboarding interests step: university-wide groups plus groups belonging to the student's own
 * department(s). Other departments' groups stay out of onboarding and remain reachable under Einstellungen › Quellen und Interessen.
 */
export function onboardingGroups(groups: readonly SourceGroup[], departments?: ReadonlySet<string>): SourceGroup[] {
  return groups.filter((group) => group.department === undefined || (departments?.has(group.department) ?? false));
}

/**
 * The steps that apply. `leftOut`: steps already answered elsewhere, which the student skips (Angaben from Obsidian:
 * `obsidianLeftOut`); the welcome and the login always stay. `outside`: no group in `quellen.json` belongs to the student's
 * department(s) yet (or the programme has no catalog), so the step stays away; Einstellungen › Quellen und Interessen still has
 * all groups.
 */
export function onboardingSteps({
  part = false,
  pos = 1,
  tracks,
  groups,
  leftOut = [],
  outside = false,
}: {
  /** The programme heads a degree made of parts with a slot to choose (`partSlot`). */
  part?: boolean;
  /** The POs the study start leaves to choose from (`poChoices`). */
  pos?: number;
  tracks: number;
  groups: number;
  leftOut?: readonly OnboardingStep[];
  outside?: boolean;
}): OnboardingStep[] {
  return ORDER.filter(
    (step) =>
      (step === "part"
        ? part
        : step === "po"
          ? pos > 1
          : step === "track"
            ? tracks > 1
            : step === "interests"
              ? groups > 0 && !outside
              : true) &&
      (step === "welcome" || step === "login" || !leftOut.includes(step)),
  );
}

/**
 * The steps whose answers came over from Obsidian (`obsidianLink.ts`), as the welcome lists them: the Über dich step with
 * either of its two.
 */
export function obsidianTaken(answers: ObsidianAnswers): OnboardingStep[] {
  return ORDER.filter((step) =>
    step === "programme"
      ? answers.programme !== undefined
      : step === "start"
        ? answers.studyStart !== undefined
        : step === "track"
          ? answers.track !== undefined
          : step === "about" && (answers.firstName !== undefined || answers.targetGrade !== undefined),
  );
}

/**
 * The steps the short path after Angaben from Obsidian leaves out: those the link answered, unless the student opened one again
 * from "Deine Angaben" (`opened`); Über dich only with both of its answers, since a missing one is still asked. The interests
 * always: Obsidian has no groups, and Einstellungen › Quellen und Interessen has them.
 */
export function obsidianLeftOut(answers: ObsidianAnswers, opened: readonly OnboardingStep[]): OnboardingStep[] {
  const complete = obsidianTaken(answers).filter(
    (step) => step !== "about" || (answers.firstName !== undefined && answers.targetGrade !== undefined),
  );
  return [...complete.filter((step) => !opened.includes(step)), "interests"];
}

/**
 * The step to show: the one asked for, or, when it no longer applies (the Variante after picking a programme with one), the
 * nearest step before it, so the student never jumps forward unasked.
 */
export function shownStep(steps: readonly OnboardingStep[], wanted: OnboardingStep): OnboardingStep {
  if (steps.includes(wanted)) return wanted;
  const earlier = ORDER.slice(0, ORDER.indexOf(wanted)).filter((step) => steps.includes(step));
  return earlier[earlier.length - 1] ?? steps[0] ?? "welcome";
}

/** The neighbour in the sequence, null at either end. */
export function neighbour(steps: readonly OnboardingStep[], step: OnboardingStep, by: 1 | -1): OnboardingStep | null {
  return steps[steps.indexOf(step) + by] ?? null;
}

/** "2 von 5": the decision steps, without the welcome; null on the welcome. */
export function stepCount(
  steps: readonly OnboardingStep[],
  step: OnboardingStep,
): { index: number; count: number } | null {
  const decisions: readonly OnboardingStep[] = steps.filter((s) => s !== "welcome");
  const index = decisions.indexOf(step);
  return index < 0 ? null : { index: index + 1, count: decisions.length };
}

/** The later of two steps in the sequence: how far the student has come. */
export function furthestOf(a: OnboardingStep, b: OnboardingStep): OnboardingStep {
  return ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a;
}

/** Whether moving from `from` to `to` leaves or jumps past the programme step. */
export function crossesProgramme(from: OnboardingStep, to: OnboardingStep): boolean {
  const programme = ORDER.indexOf("programme");
  return ORDER.indexOf(from) <= programme && ORDER.indexOf(to) > programme;
}

/** The steps whose answer "Deine Angaben" lists; the welcome asks nothing, and the login is the step it leads to. */
const ANSWERS: readonly OnboardingStep[] = [
  "programme",
  "part",
  "start",
  "po",
  "track",
  "about",
  "interests",
  "storage",
];

/**
 * The steps "Deine Angaben" lists: those the student has reached (up to `furthest`, also when they went back), in the sequence's
 * order, and those answered from Obsidian (`taken`), also before they are reached or where the short path leaves them out. Above
 * the step (a phone, a narrow iPad) it leaves out the step on screen, whose choices stand right under it; beside the step
 * (`beside`, a wide iPad) it lists that one too, marked, so the column says where the student is.
 */
export function summarySteps(
  steps: readonly OnboardingStep[],
  current: OnboardingStep,
  furthest: OnboardingStep,
  beside: boolean,
  taken: readonly OnboardingStep[] = [],
): OnboardingStep[] {
  const reached = ORDER.indexOf(furthestOf(current, furthest));
  return ORDER.filter(
    (step) =>
      ANSWERS.includes(step) &&
      (beside || step !== current) &&
      (taken.includes(step) || (steps.includes(step) && ORDER.indexOf(step) <= reached)),
  );
}

/**
 * The study starts as a table of study years, newest first: the winter semester on the left and the summer semester that
 * follows it on the right, as a student counts ("angefangen im Winter 2024"). A study year whose other half lies outside the
 * choices has an empty cell there.
 */
export function studyYears(
  choices: readonly SemesterName[],
): { winter: SemesterName | null; summer: SemesterName | null }[] {
  const years = new Map<number, { winter: SemesterName | null; summer: SemesterName | null }>();
  for (const name of choices) {
    const id = parseSemesterName(name);
    if (!id) continue;
    // A summer semester belongs to the study year that began the October before.
    const year = id.term === "winter" ? id.year : id.year - 1;
    const row = years.get(year) ?? { winter: null, summer: null };
    years.set(year, id.term === "winter" ? { ...row, winter: name } : { ...row, summer: name });
  }
  return [...years.entries()].sort(([a], [b]) => b - a).map(([, row]) => row);
}

/** The narrowest column a step takes on an iPad. */
const COLUMN_MIN = 560;

/**
 * An iPad step's column without "Deine Angaben" beside it: about two thirds of the screen, at least 560 pt and never past the
 * margins. A 560 pt column centred in a 1,376 pt landscape screen left half the page empty and the step's dots 450 pt away from
 * it (review o3).
 */
export function stepColumn(width: number, margin: number): number {
  return Math.min(width - 2 * margin, Math.max(COLUMN_MIN, Math.round((width * 2) / 3)));
}

/** "Deine Angaben" beside the step: its share of a wide iPad, and the bounds that keep a row's state beside its title. */
const SIDE_SHARE = 0.36;
const SIDE_MIN = 320;
const SIDE_MAX = 480;

/**
 * A wide iPad's two columns: "Deine Angaben" at about a third, the step in the rest, `gap` apart, filling the page between its
 * margins (design.md › Width: no content capped with empty page beside it).
 */
export function sideColumns(width: number, margin: number, gap: number): { side: number; step: number } {
  const side = Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(width * SIDE_SHARE)));
  return { side, step: width - 2 * margin - gap - side };
}
