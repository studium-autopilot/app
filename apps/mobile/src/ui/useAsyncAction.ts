import { useCallback, useEffect, useRef, useState } from "react";
import { asyncLock, runLocked, type Guarded } from "./asyncLock";

/**
 * One screen's async actions: which one runs (`busy`, for its button), a lock so a second tap before the answer sends nothing,
 * and `alive()` so what follows an answer (a toast, closing the sheet, a state update) is skipped once the screen is gone. The busy
 * state clears however the action ends.
 */
export function useAsyncAction<K extends string = "run">(): {
  busy: K | null;
  run: <T>(kind: K, task: () => Promise<T>) => Promise<Guarded<T>>;
  alive: () => boolean;
} {
  const [busy, setBusy] = useState<K | null>(null);
  const lock = useRef(asyncLock());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const alive = useCallback(() => mounted.current, []);
  const run = useCallback(<T,>(kind: K, task: () => Promise<T>) => {
    if (lock.current.held) return Promise.resolve<Guarded<T>>({ ran: false });
    setBusy(kind);
    return runLocked(lock.current, task, () => {
      if (mounted.current) setBusy(null);
    });
  }, []);
  return { busy, run, alive };
}
