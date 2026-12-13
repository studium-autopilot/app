import { assignment, countsInChoice, orientationKind, orientationRuleOf, trackRules, type ModuleFacts, type ModuleState, type ProgrammeCatalog, type TrackChoice } from "@studium-autopilot/core";
import { joinParts, keepParts, partRuns, percent } from "../../ui/format";
import { ORIENTATION_LABEL } from "../../ui/labels";
import { Txt } from "../../ui/Text";
import { factLine } from "./factLine";

/**
 * Where the module stands in the regulations: "Orientierungsprüfung" (or "Fristmodule", `ORIENTATION_LABEL`), the block it counts in (as if planned; left to the
 * "Zählt in" row where the student chooses) and, with more than one weighted group, that group's share of the Gesamtnote.
 */
function regulationLine(catalog: ProgrammeCatalog, module: ModuleFacts, state: ModuleState | undefined, track: TrackChoice): string | null {
  const rules = trackRules(catalog, track);
  const parts: string[] = [];
  const orientation = orientationRuleOf(rules, module.code);
  if (orientation) parts.push(ORIENTATION_LABEL[orientationKind(orientation)].name);
  if (!state?.additional) {
    const current: ModuleState = state ?? { code: module.code, status: "open" };
    const block = assignment(catalog, module, { ...current, status: current.status === "open" ? "planned" : current.status }, track)?.block;
    if (block && !countsInChoice(catalog, module, track)) parts.push(block.name);
    const group = block && module.graded && rules.grade.groups.length > 1 ? rules.grade.groups.find((g) => g.blocks.includes(block.id)) : undefined;
    if (group) parts.push(`${percent(group.weight)} der Gesamtnote`);
  }
  return joinParts(...parts) || null;
}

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
