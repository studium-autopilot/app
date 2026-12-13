import { compareSemesters, type SemesterName } from "@studium-autopilot/core";
import { useActions, useSnapshot } from "../../state/store";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { useNow } from "../model/useNow";
import { leaveChoices } from "./profileChoices";

/** Urlaubssemester: a tick per semester from the study start to the coming one; they don't count as study semesters. */
export function LeaveSheet() {
  const { study } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const { studyStart, leaveSemesters } = study.profile;
  const toggle = (name: SemesterName) =>
    void actions.updateProfile({
      leaveSemesters: leaveSemesters.includes(name) ? leaveSemesters.filter((s) => s !== name) : [...leaveSemesters, name].sort(compareSemesters),
    });
  return (
    <SheetScreen title="Urlaubssemester">
      <RowGroup>
        {leaveChoices(studyStart, today, leaveSemesters).map((name) => {
          const marked = leaveSemesters.includes(name);
          return <Row key={name} title={name} end={{ kind: "select", checked: marked, onToggle: () => toggle(name), label: `${name} als Urlaubssemester` }} onPress={() => toggle(name)} />;
        })}
      </RowGroup>
    </SheetScreen>
  );
}
