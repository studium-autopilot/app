/**
 * The Windows app only: the bridge's secrets as the store reads them, without the sync relay's and the ILIAS session, which only
 * the main process may name (it refuses them, `MAIN_PROCESS_SECRET`). Reading one gives none and deleting one is nothing to do
 * here: when the app's start clears an earlier install's secrets (`openRuntime.ts`), the main process clears that install's relay
 * space by itself (`apps/desktop/src/main/relay/mainRelay.ts`), and the session goes with the cookies (`clearCookies`). Writing
 * one stays refused.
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
