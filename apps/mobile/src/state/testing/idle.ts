/**
 * Test support, imported only by tests: waits for the refresh a launch started on its own. `foreground()` doesn't join it once it
 * runs (the 15 minutes count from its start), so a test waits until the snapshot says no refresh runs any more.
 */
import type { AppStore } from "../store";

/** Resolves once no refresh runs. */
export function idle(store: AppStore): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (store.getSnapshot().connections.refresh.running) return;
      stop();
      resolve();
    };
    const stop = store.subscribe(check);
    check();
  });
}
