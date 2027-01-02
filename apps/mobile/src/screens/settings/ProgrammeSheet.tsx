import {
  headedDegree,
  isOtherProgramme,
  OTHER_PROGRAMME,
  partSlot,
  poOfFamily,
  programmeOf,
} from "@studium-autopilot/core";
import { useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { requestableProgramme } from "../../services/programmeRequest";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { SheetScreen } from "../../ui";
import { ProgrammeStep } from "../onboarding/OnboardingProgrammeSteps";
import { missingProgrammeAction } from "./programmeText";
import { offersSuggestions } from "./suggestionText";
import { goBack } from "../../runtime/navigation";
import { useNow } from "../model/useNow";
import { PartSheet } from "./PartSheet";

/**
 * Studiengang, from Einstellungen: the first start's picker; a pick is stored and closes the sheet, as iOS lists of choices do.
 * A programme that heads a degree made of parts is stored with the degree's other parts that still fit it, and the sheet goes on
 * to its second part (`PartSheet`), as the first start's next step does; a single programme clears them. The programme the student
 * is in as a single programme (a B.Ed. from before parts) stays one until the part step's pick (`partsOfPick`).
 * "Mein Studiengang fehlt" first asks for the name, so it changes nothing until "Senden" ("Übernehmen" in the Windows app, which sends
 * no "Fehlt etwas?"), which stores the programme `other` and asks for it (`askForProgramme`), as the first start does.
 */
export function ProgrammeSheet() {
  const actions = useActions();
  const { study, settings } = useSnapshotSelector((s) => ({ study: s.study, settings: s.settings }), shallowEqual);
  const { today } = useNow();
  const [missing, setMissing] = useState(isOtherProgramme(study.profile));
  const [partStep, setPartStep] = useState(false);
  // A name typed before the list existed isn't one to send again: the student picks it from the list.
  const [name, setName] = useState(() => requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "");
  const send = () => {
    void actions.study.updateProfile({ programme: OTHER_PROGRAMME });
    void actions.study.askForProgramme(name);
    goBack("/einstellungen");
  };
  if (partStep) return <PartSheet />;
  return (
    <SheetScreen
      title="Studiengang"
      keyboard
      action={
        missing
          ? {
              label: missingProgrammeAction(offersSuggestions(desktopScreens())),
              onPress: send,
              disabled: requestableProgramme(name) === null,
            }
          : undefined
      }
    >
      <ProgrammeStep
        onPicked={(family) => {
          // The same programme keeps its PO; another one takes the PO the stored study start puts the student under, worked out
          // in the write with the parts of the degree it heads. The catalog follows; a Variante the new one doesn't have goes back to
          // "noch offen" (`writeProfile`).
          const written = actions.study.chooseFamily(family);
          // A degree with a part to choose goes on to it once stored, so the part page shows this one's parts.
          const degree = headedDegree({
            programme: poOfFamily(family, programmeOf(study.profile), study.profile.studyStart, today),
          });
          if (degree && partSlot(degree.frame)) void written.then(() => setPartStep(true));
          else goBack("/einstellungen");
        }}
        missing={{ picked: missing, onPick: () => setMissing(true), name, onName: setName }}
      />
    </SheetScreen>
  );
}
