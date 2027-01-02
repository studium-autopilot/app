import type { ModuleFacts, ModuleState, ProgrammeCatalog, Term, TrackChoice } from "@studium-autopilot/core";
import { assessment, ects, joinParts, keepParts, listed, partRuns, Txt } from "../../ui";
import { regulationLine } from "./regulationLine";

const TERMS: Readonly<Record<Term, string>> = { winter: "WS", summer: "SS" };
const LANGUAGES: Readonly<Record<ModuleFacts["languages"][number], string>> = {
  de: "Deutsch",
  en: "Englisch",
  fr: "Französisch",
  es: "Spanisch",
  it: "Italienisch",
  pt: "Portugiesisch",
};

function factLine(module: ModuleFacts, running: boolean): string {
  return joinParts(
    ects(module.ects),
    module.recommendedSemester > 0 ? `${module.recommendedSemester}. FS` : null,
    !running && module.offered.length ? module.offered.map((term) => TERMS[term]).join(" und ") : null,
    assessment(module.assessment),
    module.languages.length && module.languages.join() !== "de"
      ? listed(module.languages.map((language) => LANGUAGES[language]))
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
    keepParts(factLine(module, running)),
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
