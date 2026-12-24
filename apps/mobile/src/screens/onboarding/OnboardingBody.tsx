/** The active step's body view for OnboardingScreen. */
import {
  OTHER_PROGRAMME,
  poOfFamily,
  type DegreeParts,
  type GradeScale,
  type IsoDate,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
  type TrackChoice,
} from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { targetHint } from "../../ui";
import type { StorageRoot } from "../settings/storageText";
import { FolderStep, type FolderPick } from "./FolderStep";
import type { OnboardingStep } from "./onboardingSteps";
import {
  AboutStep,
  InterestsStep,
  LoginStep,
  PoStep,
  ProgrammeStep,
  StartStep,
  TrackStep,
  type PoPick,
} from "./OnboardingStepViews";
import { PartStep } from "./PartStep";
import { StorageRow } from "./StorageRow";
import { WelcomeStep } from "./WelcomeStep";

export interface OnboardingBodyProps {
  step: OnboardingStep;
  fromObsidian: boolean;
  noObsidian: boolean;
  other: boolean;
  unanswered: boolean;
  mixedScales: boolean;
  programmeId: ProgrammeId;
  studyStart: SemesterName;
  today: IsoDate;
  degree: DegreeParts | null;
  poPicks: readonly PoPick[];
  track: TrackChoice;
  firstName: string;
  targetGrade: string;
  gradeScale: GradeScale;
  gradeProblem: boolean;
  missingName: string;
  storage: StorageRoot;
  /** The sign-in runs: the place for the documents stays as it is. */
  signingIn: boolean;
  folder: FolderPick | null;
  loginFields: ReactNode;
  loginRemedy: ReactNode;
  onPickProgramme: (programme: string) => void;
  onPickPart: (subject: ProgrammeFamily | null) => void;
  onChangeStart: (start: SemesterName) => void;
  onPickTrack: (track: TrackChoice) => void;
  onFirstName: (name: string) => void;
  onTargetGrade: (grade: string) => void;
  onMissingName: (name: string) => void;
  onStorage: (root: StorageRoot) => void;
}

export function OnboardingBody({
  step,
  fromObsidian,
  noObsidian,
  other,
  unanswered,
  mixedScales,
  programmeId,
  studyStart,
  today,
  degree,
  poPicks,
  track,
  firstName,
  targetGrade,
  gradeScale,
  gradeProblem,
  missingName,
  storage,
  signingIn,
  folder,
  loginFields,
  loginRemedy,
  onPickProgramme,
  onPickPart,
  onChangeStart,
  onPickTrack,
  onFirstName,
  onTargetGrade,
  onMissingName,
  onStorage,
}: OnboardingBodyProps) {
  switch (step) {
    case "welcome":
      return <WelcomeStep fromObsidian={fromObsidian} noObsidian={noObsidian} />;
    case "programme":
      return (
        <ProgrammeStep
          unanswered={unanswered}
          onPicked={(picked) => onPickProgramme(poOfFamily(picked, programmeId, studyStart, today))}
          missing={{
            picked: other,
            onPick: () => onPickProgramme(OTHER_PROGRAMME),
            name: missingName,
            onName: onMissingName,
          }}
        />
      );
    case "part":
      return degree ? <PartStep degree={degree} onPicked={onPickPart} /> : null;
    case "start":
      return <StartStep value={studyStart} onChange={onChangeStart} />;
    case "po":
      return poPicks.length ? <PoStep picks={poPicks} start={studyStart} /> : null;
    case "track":
      return <TrackStep value={track} onChange={onPickTrack} />;
    case "about":
      return (
        <AboutStep
          name={firstName}
          onName={onFirstName}
          grade={targetGrade}
          onGrade={onTargetGrade}
          hint={targetHint(gradeScale)}
          gradeProblem={gradeProblem}
          withGrade={!other && !mixedScales}
        />
      );
    case "interests":
      return <InterestsStep />;
    case "storage":
      return folder ? <FolderStep folder={folder} /> : null;
    case "login":
      return (
        <LoginStep
          fields={loginFields}
          remedy={loginRemedy}
          storage={<StorageRow value={storage} locked={signingIn} onChange={onStorage} />}
        />
      );
  }
}
