import * as Haptics from "expo-haptics";
import { useCallback, useRef, useState } from "react";
import type { PlanAnswer } from "../../services/planSetup";
import { useActions } from "../../state/store";
import { useToast } from "../../ui";
import { useHandoff } from "./useHandoff";

/**
 * Making the plan for the first time, under the lock that opens (`PlanSetupDone`): it covers the page before the plan is written, so
 * the plan never shows a moment early, and leaves (`ready`) only once it stands. "Rückgängig" comes after, on the plan itself.
 */
export function useUnlock() {
  const actions = useActions();
  const toast = useToast();
  const { end } = useHandoff();
  const [state, setState] = useState<"none" | "writing" | "ready">("none");
  const undo = useRef<(() => void) | null>(null);
  const unlock = async (answer: PlanAnswer) => {
    if (state !== "none") return;
    setState("writing");
    try {
      const before = await actions.learning.setUpPlan(answer);
      undo.current = () => void actions.learning.undoPlanSetup(before);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      end();
      setState("ready");
    } catch (error) {
      // Not written: the page it was asked from is still there under the lock.
      setState("none");
      throw error;
    }
  };
  const seen = useCallback(() => {
    setState("none");
    const takeBack = undo.current;
    undo.current = null;
    if (takeBack) toast({ text: "Lernplan erstellt.", action: { label: "Rückgängig", onPress: takeBack } });
  }, [toast]);
  return { unlock, opening: state !== "none", ready: state === "ready", seen };
}
