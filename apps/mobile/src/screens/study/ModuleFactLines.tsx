import {
  unitOf,
  type AmountUnit,
  type ModuleFacts,
  type ModuleState,
  type ProgrammeCatalog,
  type Term,
  type TrackChoice,
} from "@studium-autopilot/core";
import { assessment, joinParts, keepParts, moduleAmount, partRuns, Txt } from "../../ui";
import { regulationLine } from "./regulationLine";

const TERMS: Readonly<Record<Term, string>> = { winter: "WS", summer: "SS" };
const LANGUAGES: Readonly<Record<"de" | "en", string>> = { de: "Deutsch", en: "Englisch" };

export function factLine(module: ModuleFacts, running: boolean, unit: AmountUnit): string {
  return joinParts(
    moduleAmount(module.ects, unit),
    module.recommendedSemester > 0 ? `${module.recommendedSemester}. FS` : null,
    !running && module.offered.length
      ? module.offered.map((term) => TERMS[term]).join(" und ") + (module.everySecondYear ? " alle zwei Jahre" : "")
      : null,
    assessment(module.assessment),
    module.languages.length && module.languages.join() !== "de"
      ? module.languages.map((language) => LANGUAGES[language]).join(" und ")
      : null,
    module.graded || /\bunbenotet\b/i.test(module.assessment) ? null : "unbenotet",
  );
}

/**
 * A module's facts as the handbook's chips said them, then in `faint` where it stands in the regulations: one line (wrapping
 * between its parts) at the top of the module's Modulinfo.
 */
export function ModuleFactLines({
  catalog,
  module,
  state,
  track,
  running,
}: {
  catalog: ProgrammeCatalog;
  module: ModuleFacts;
  state: ModuleState | undefined;
  track: TrackChoice;
  running: boolean;
}) {
  const regulations = regulationLine(catalog, module, state, track);
  const [facts, regulationRun] = partRuns([
    keepParts(factLine(module, running, unitOf(catalog))),
    regulations && keepParts(regulations),
  ]);
  return (
    <Txt variant="meta" tone="muted">
      {facts}
      {regulationRun ? (
        <Txt variant="meta" tone="faint">
          {regulationRun}
        </Txt>
      ) : null}
    </Txt>
  );
}
