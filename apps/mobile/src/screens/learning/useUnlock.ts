import * as Haptics from "expo-haptics";
import { useCallback, useRef, useState } from "react";
import type { PlanAnswer } from "../../services/planSetup";
import { useActions } from "../../state/store";
import { useToast } from "../../ui";
import { useHandoff } from "./useHandoff";

/**
 * Making the plan for the first time, under the lock that opens (`PlanSetupDone`): it covers the page before the plan is written, so
 * the plan never shows a moment early, and leaves (`ready`) only once it stands. "Rückgängig" comes after, on the plan itself. A plan
 * that couldn't be written is said so, on the page it was asked from; `unlock` answers whether it was.
 */
export function useUnlock() {
  const actions = useActions();
  const toast = useToast();
  const { end } = useHandoff();
  const [state, setState] = useState<"none" | "writing" | "ready">("none");
  const undo = useRef<(() => void) | null>(null);
  const unlock = async (answer: PlanAnswer): Promise<boolean> => {
    if (state !== "none") return false;
    setState("writing");
    try {
      const before = await actions.learning.setUpPlan(answer);
      undo.current = () => void actions.learning.undoPlanSetup(before);
    } catch {
      // Not written: the page it was asked from is still there under the lock.
      setState("none");
      toast({ text: "Der Lernplan ließ sich nicht speichern. Versuch es noch einmal." });
      return false;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    end();
    setState("ready");
    return true;
  };
  const seen = useCallback(() => {
    setState("none");
    const takeBack = undo.current;
    undo.current = null;
    if (takeBack) toast({ text: "Lernplan erstellt.", action: { label: "Rückgängig", onPress: takeBack } });
  }, [toast]);
  return { unlock, opening: state !== "none", ready: state === "ready", seen };
}
