import type { ListSuggestion, ModuleCode } from "@studium-autopilot/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { setupModules, stillProposing, type SetupModule } from "./planSetupModel";

/**
 * The modules the setup is about, each with its chapters or the device's proposal for them; `again`: only those with a plan.
 * `ready`: the device has looked for all of them, so that a plan made now leaves none out.
 */
export function useSetupModules(again = false): { modules: SetupModule[]; ready: boolean } {
  const { plan, study } = useSnapshotSelector((s) => ({ plan: s.plan, study: s.study }), shallowEqual);
  const { today } = useNow();
  const without = again ? NONE : plan.without;
  const found = useSuggestions(without.map((m) => m.moduleCode));
  const modules = useMemo(
    () => setupModules(again ? { ...plan, without: [] } : plan, found, study.calendar, today),
    [again, plan, found, study.calendar, today],
  );
  return { modules, ready: !stillProposing(without, found) };
}

const NONE: readonly { moduleCode: ModuleCode }[] = [];

/**
 * The chapters the device can propose per module without a list, read when the modules or their documents change. A module it was
 * asked about is in the map, also with nothing to propose (`stillProposing`). While a first refresh brings one document after the
 * other, each reading still counts unless a later one was faster: waiting for the last would keep the page waiting as long.
 */
function useSuggestions(codes: readonly ModuleCode[]): ReadonlyMap<ModuleCode, readonly ListSuggestion[]> {
  const documents = useSnapshotSelector((s) => s.documents);
  const actions = useActions();
  const [found, setFound] = useState<ReadonlyMap<ModuleCode, readonly ListSuggestion[]>>(new Map());
  const key = codes.join("\n");
  const reading = useRef({ begun: 0, shown: 0 });
  useEffect(() => {
    const mine = ++reading.current.begun;
    const suggest = (code: ModuleCode) => actions.learning.chapterSuggestions(code).catch(() => []);
    const asked = key.split("\n").filter(Boolean);
    void Promise.all(asked.map(async (code) => [code, await suggest(code)] as const)).then((pairs) => {
      if (mine < reading.current.shown) return;
      reading.current.shown = mine;
      setFound(new Map(pairs));
    });
  }, [actions, key, documents]);
  return found;
}
