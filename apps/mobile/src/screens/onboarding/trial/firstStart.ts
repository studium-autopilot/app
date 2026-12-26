import {
  PROGRAMMES,
  programmeOf,
  type DegreeParts,
  type GradeScale,
  type IsoDate,
  type parseDecimalGrade,
  type PartRole,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
  type TrackChoice,
} from "@studium-autopilot/core";
import type { RelayStatus } from "../../../state/relay";
import type { AppSnapshot } from "../../../state/store";
import { trackLabel, typedGrade } from "../../../ui";
import type { UniLogin } from "../../settings/UniLoginForm";
import { PART_MISSING, PART_SLOT_LABEL } from "../../settings/profileChoices";
import { OTHER_PROGRAMME_LABEL } from "../../settings/programmeText";
import type { StorageRoot } from "../../settings/storageText";
import type { FolderPick } from "../FolderStep";
import type { PoPick } from "../OnboardingStepViews";
import type { OnboardingStep } from "../onboardingSteps";

/** The first start's answers and what changes them (`OnboardingScreen` holds them), for a design to draw. */
export interface FirstStart {
  step: OnboardingStep;
  steps: readonly OnboardingStep[];
  today: IsoDate;
  unanswered: boolean;
  other: boolean;
  programmeId: ProgrammeId;
  degree: DegreeParts | null;
  role: PartRole | undefined;
  partnerId: ProgrammeId | undefined;
  studyStart: SemesterName;
  poPicks: readonly PoPick[];
  track: TrackChoice;
  withGrade: boolean;
  grade: ReturnType<typeof parseDecimalGrade>;
  gradeScale: GradeScale;
  firstName: string;
  targetGrade: string;
  missingName: string;
  storage: StorageRoot;
  /** The sign-in runs. */
  busy: boolean;
  folder: FolderPick | null;
  login: UniLogin;
  relay: RelayStatus;
  fromObsidian: boolean;
  noObsidian: boolean;
  /** What Obsidian's link answered. */
  taken: readonly OnboardingStep[];
  /** The page's button waits for an answer. */
  held: boolean;
  pickProgramme: (family: ProgrammeFamily) => void;
  pickOther: () => void;
  setMissingName: (name: string) => void;
  pickPart: (subject: ProgrammeFamily | null) => void;
  changeStart: (start: SemesterName) => void;
  pickTrack: (track: TrackChoice) => void;
  setFirstName: (name: string) => void;
  setTargetGrade: (grade: string) => void;
  pickStorage: (root: StorageRoot) => void;
  goTo: (step: OnboardingStep) => void;
  /** Also a step the short path from Obsidian left out. */
  open: (step: OnboardingStep) => void;
  finish: () => void;
  pull: () => void;
}

/** Steps on one page: the page is named after its first step. */
export type Pages = readonly (readonly OnboardingStep[])[];

/** The pages that have at least one step, each with the steps that apply. */
export function pagesOf(pages: Pages, steps: readonly OnboardingStep[]): OnboardingStep[][] {
  return pages.map((page) => page.filter((step) => steps.includes(step))).filter((page) => page.length > 0);
}

/** One answer as the welcome after Obsidian and the arrival list it. */
export interface Answer {
  step: OnboardingStep;
  label: string;
  value: string;
}

/** What the student answered about their studies, in the student's words. */
export function studyAnswers(
  study: AppSnapshot["study"],
  { start, track, missingName }: { start: string | null; track: TrackChoice; missingName: string },
): Answer[] {
  const { profile, catalog } = study;
  const other = profile.programme === "other";
  const name = other
    ? missingName.trim() || OTHER_PROGRAMME_LABEL
    : PROGRAMMES.find((p) => p.id === programmeOf(profile))?.name;
  return [
    ...(name ? [{ step: "programme" as const, label: "Studiengang", value: name }] : []),
    ...(start ? [{ step: "start" as const, label: "Studienbeginn", value: start }] : []),
    ...(!other && catalog.tracks.length > 1
      ? [{ step: "track" as const, label: "Variante", value: trackLabel(catalog, track) }]
      : []),
  ];
}

export function partValue({ role, partnerId }: Pick<FirstStart, "role" | "partnerId">): {
  label: string;
  value: string;
} {
  return {
    label: role ? PART_SLOT_LABEL[role] : "Nebenfach",
    value:
      partnerId === undefined ? PART_MISSING : (PROGRAMMES.find((p) => p.id === partnerId)?.part?.name ?? PART_MISSING),
  };
}

export const gradeValue = (start: FirstStart): string | null =>
  start.withGrade && start.grade.kind === "grade" ? typedGrade(start.grade.value, start.gradeScale) : null;
