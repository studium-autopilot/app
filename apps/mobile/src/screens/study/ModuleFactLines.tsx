import {
  unitOf,
  type ModuleFacts,
  type ModuleState,
  type ProgrammeCatalog,
  type TrackChoice,
} from "@studium-autopilot/core";
import { keepParts, partRuns, Txt } from "../../ui";
import { factLine } from "./factLine";
import { regulationLine } from "./regulationLine";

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
