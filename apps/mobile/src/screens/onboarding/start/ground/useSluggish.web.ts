import { useSyncExternalStore } from "react";

let sluggish = false;
const listeners = new Set<() => void>();

/** The screen can't keep up with the moving ground (`stage/sluggish.ts`). It stays so for this start: to and fro would be worse. */
export function saySluggish(): void {
  if (sluggish) return;
  sluggish = true;
  // In test builds only: a measurement has to see whether and when this happened.
  if (process.env.EXPO_PUBLIC_SA_DEBUG === "1") performance.mark("sluggish");
  listeners.forEach((hear) => hear());
}

const listen = (hear: () => void) => {
  listeners.add(hear);
  return () => void listeners.delete(hear);
};

/** From then on the start is as calm as with Reduce Motion: what is on its way arrives, and after it the pages fade. */
export const useSluggish = (): boolean => useSyncExternalStore(listen, () => sluggish);
