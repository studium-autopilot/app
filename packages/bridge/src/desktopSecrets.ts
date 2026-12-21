/**
 * The Windows app only: the bridge's secrets as the store reads them, without the sync relay's, which only the main process may
 * name (it refuses them, `MAIN_PROCESS_SECRET`). Reading one gives none and deleting one is nothing to do here: the main process
 * clears a space an earlier install left by itself (`apps/desktop/src/main/relay/mainRelay.ts`) when the app's start clears that
 * install's other secrets (`openRuntime.ts`). Writing one stays refused.
 */
import { MAIN_PROCESS_SECRET, type DesktopSecrets } from "./desktopBridge";

export function desktopSecrets(secrets: DesktopSecrets): DesktopSecrets {
  return {
    get: async (key) => (MAIN_PROCESS_SECRET.test(key) ? null : secrets.get(key)),
    set: (key, value) => secrets.set(key, value),
    delete: async (key) => {
      if (!MAIN_PROCESS_SECRET.test(key)) await secrets.delete(key);
    },
  };
}
