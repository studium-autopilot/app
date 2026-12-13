import { headedDegree, isOtherProgramme, OTHER_PROGRAMME, partSlot, partsOfPick, poOfFamily, programmeOf } from "@studium-autopilot/core";
import { useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { requestableProgramme } from "../../services/programmeRequest";
import { useActions, useSnapshot } from "../../state/store";
import { SheetScreen } from "../../ui/SheetScreen";
import { ProgrammeStep } from "../onboarding/OnboardingStepViews";
import { missingProgrammeAction } from "./programmeText";
import { offersSuggestions } from "./suggestionText";
import { goBack } from "../../ui/navigation";
import { useNow } from "../model/useNow";
import { PartSheet } from "./PartSheet";

/**
 * Studiengang, from Einstellungen: the first start's picker; a pick is stored and closes the sheet, as iOS lists of choices do.
 * A programme that heads a degree made of parts is stored with the degree's other parts that still fit it, and the sheet goes on
 * to its second part (`PartSheet`), as the first start's next step does; a single programme clears them.
 * "Mein Studiengang fehlt" first asks for the name, so it changes nothing until "Senden" ("Übernehmen" in the Windows app, which sends
 * no "Fehlt etwas?"), which stores the programme `other` and asks for it (`askForProgramme`), as the first start does.
 */
export function ProgrammeSheet() {
  const actions = useActions();
  const { study, settings } = useSnapshot();
  const { today } = useNow();
  const [missing, setMissing] = useState(isOtherProgramme(study.profile));
  const [partStep, setPartStep] = useState(false);
  // A name typed before the list existed isn't one to send again: the student picks it from the list.
  const [name, setName] = useState(() => requestableProgramme(settings.programmeRequest?.programme ?? "") ?? "");
  const send = () => {
    void actions.updateProfile({ programme: OTHER_PROGRAMME });
    void actions.askForProgramme(name);
    goBack("/einstellungen");
  };
  if (partStep) return <PartSheet />;
  return (
    <SheetScreen title="Studiengang" keyboard action={missing ? { label: missingProgrammeAction(offersSuggestions(desktopScreens())), onPress: send, disabled: requestableProgramme(name) === null } : undefined}>
      <ProgrammeStep
        onPicked={(family) => {
          // The same programme keeps its PO; another one takes the PO the study start puts the student under.
          const programme = poOfFamily(family, programmeOf(study.profile), study.profile.studyStart, today);
          const parts = partsOfPick(study.profile, programme);
          // The catalog follows the programme; a Variante the new one doesn't have goes back to "noch offen" (`writeProfile`). The
          // part page opens once the degree is stored, so it shows this one's parts.
          const written = actions.updateProfile({ programme, parts });
          const degree = parts && headedDegree({ programme, parts });
          if (degree && partSlot(degree.frame)) void written.then(() => setPartStep(true));
          else goBack("/einstellungen");
        }}
        missing={{ picked: missing, onPick: () => setMissing(true), name, onName: setName }}
      />
    </SheetScreen>
  );
}
