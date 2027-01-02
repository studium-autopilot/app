import type { TrackChoice } from "@studium-autopilot/core";
import { poLabel, trackChoices } from "../../../settings/profileChoices";
import type { Question } from "../pages/KnownPage";
import type { FirstStart } from "./useFirstStart";
import type { Own } from "./useOwn";

/**
 * What else is asked beside the semester, and only where it changes something: the regulations where the study start leaves two,
 * unless the university named them, and the Variante where this semester hangs on it. `open`: the Variante is still to be said.
 */
export function questionsOf(
  start: FirstStart,
  own: Own | null,
  named: boolean,
): { questions: Question[]; open: boolean } {
  if (!own) return { questions: [], open: false };
  const regulations = named
    ? []
    : start.poPicks(own.semester).map((pick): Question => ({
        key: pick.family.family,
        question: pick.label ? `Prüfungsordnung, ${pick.label}` : "Prüfungsordnung",
        choices: pick.choices.map((programme) => ({ key: programme.id, label: poLabel(pick.family, programme) })),
        chosen: pick.value,
        onChoose: pick.onChange,
      }));
  const asksTrack = own.open || start.track !== null;
  const variante: Question = {
    ...{ key: "track", question: "Welche Variante?", choices: trackChoices(start.catalog), chosen: start.track },
    onChoose: (id) => start.pickTrack(id as TrackChoice),
  };
  return {
    questions: [...regulations, ...(asksTrack ? [variante] : [])],
    open: asksTrack && start.track === null,
  };
}
