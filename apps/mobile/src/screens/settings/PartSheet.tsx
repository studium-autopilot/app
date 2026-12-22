import { headedDegree, isOtherProgramme, partSlot, poOfFamily, withPart } from "@studium-autopilot/core";
import { useActions, useSnapshotSelector } from "../../state/store";
import { goBack } from "../../runtime/navigation";
import { SheetScreen } from "../../ui";
import { useNow } from "../model/useNow";
import { PartStep } from "../onboarding/PartStep";
import { PART_SLOT_LABEL, partInSlot } from "./profileChoices";

/**
 * The degree's second part, the Nebenfach or second subject: from its row in Einstellungen, and as the Studiengang sheet's next
 * page after a programme that heads a degree made of parts. The first start's part step; a pick takes its PO by the stored study
 * start, is stored for the first part the sheet showed (`chooseParts`) and closes the sheet.
 */
export function PartSheet() {
  const actions = useActions();
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const degree = isOtherProgramme(study.profile) ? null : headedDegree(study.profile);
  const slot = degree && partSlot(degree.frame);
  const head = degree?.parts[0];
  return (
    <SheetScreen title={slot ? PART_SLOT_LABEL[slot.role] : "Studiengang"}>
      {degree && head !== undefined ? (
        <PartStep
          degree={degree}
          onPicked={(family) => {
            const part = family ? poOfFamily(family, partInSlot(degree) ?? "", study.profile.studyStart, today) : null;
            void actions.study.chooseParts(head, withPart(degree, part));
            goBack("/einstellungen");
          }}
        />
      ) : null}
    </SheetScreen>
  );
}
