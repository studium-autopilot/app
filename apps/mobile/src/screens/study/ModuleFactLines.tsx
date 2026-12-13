import type { ModuleFacts, ModuleState, ProgrammeCatalog, TrackChoice } from "@studium-autopilot/core";
import { keepParts, partRuns } from "../../ui/format";
import { Txt } from "../../ui/Text";
import { factLine } from "./factLine";
import { regulationLine } from "./regulationLine";

/**
 * A module's facts as the handbook's chips said them, then in `faint` where it stands in the regulations: one line (wrapping
 * between its parts) at the top of the module's Modulinfo; without the exam's form where a page says it elsewhere (`form`).
 */
export function ModuleFactLines({ catalog, module, state, track, running, form = true }: { catalog: ProgrammeCatalog; module: ModuleFacts; state: ModuleState | undefined; track: TrackChoice; running: boolean; form?: boolean }) {
  const regulations = regulationLine(catalog, module, state, track);
  const [facts, regulationRun] = partRuns([keepParts(factLine(module, running, form)), regulations && keepParts(regulations)]);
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
