import { useActions, useSnapshotSelector } from "../../state/store";
import { SheetScreen } from "../../ui";
import { StartStep } from "../onboarding/OnboardingStepViews";

/** Studienbeginn, from Einstellungen: the first start's table. It stays open after a pick, which says what it makes of today. */
export function StartSheet() {
  const { studyStart, leaveSemesters } = useSnapshotSelector((s) => s.study.profile);
  const actions = useActions();
  return (
    <SheetScreen title="Studienbeginn">
      <StartStep
        value={studyStart}
        leave={leaveSemesters}
        // The write takes the stored PO along (`writeProfile`): one the old start put the student under follows the new start,
        // one they chose stays while the new start allows it.
        onChange={(start) => void actions.study.updateProfile({ studyStart: start })}
      />
    </SheetScreen>
  );
}
