import { stateOf, type ExamSitting, type ModuleCode, type ModuleState } from "@studium-autopilot/core";
import { useRef } from "react";
import { useActions, useSnapshotSelector } from "../../state/store";
import { registerPatch, withdrawPatch } from "./almaRegistration";

/**
 * "in Alma angemeldet" switched for a module and sitting (Prüfungen' checklist): on writes `registerPatch`,
 * off `withdrawPatch`. What each module was before it went on is kept for the visit, so switching off again puts back exactly that.
 */
export function useAlmaSwitch(): (code: ModuleCode, sitting: ExamSitting, on: boolean, mainExamAhead: boolean) => void {
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const before = useRef(new Map<ModuleCode, ModuleState>());
  return (code, sitting, on, mainExamAhead) => {
    const state = stateOf(study.modules, code);
    if (on) {
      before.current.set(code, state ?? { code, status: "open" });
      void actions.study.setModuleState(code, registerPatch(state, sitting));
      return;
    }
    const patch = withdrawPatch(state, before.current.get(code), mainExamAhead);
    before.current.delete(code);
    if (patch) void actions.study.setModuleState(code, patch);
  };
}
