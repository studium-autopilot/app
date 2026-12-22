import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { useActions } from "../../state/store";

/**
 * Philip, 11.11.: a change stays marked "bis man ausklappt". Expanding it counts as seen; the mark goes when the student leaves
 * the screen, so what was just opened doesn't vanish while it is being read. Returns `see(ids)` for what was expanded.
 */
export function useSeenOnLeave(): (ids: readonly string[]) => void {
  const { markChangesSeen } = useActions().documents;
  const pending = useRef(new Set<string>());
  useFocusEffect(
    useCallback(
      () => () => {
        if (!pending.current.size) return;
        const ids = [...pending.current];
        pending.current.clear();
        void markChangesSeen(ids);
      },
      [markChangesSeen],
    ),
  );
  return useCallback((ids: readonly string[]) => {
    for (const id of ids) pending.current.add(id);
  }, []);
}
