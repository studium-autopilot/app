/**
 * The Windows app only (docs/desktop.md › Sync relay): our relay as the renderer's `SyncBackend`, each call answered by the main
 * process, which holds the space key S and the device token T, seals and opens the files and sends the requests
 * (`apps/desktop/src/main/relay/`). What crosses is what the sync works with: the files' plain text, the listing, versions and
 * reasons; S and T never do. The relay sends no word of other devices' changes, so `onChange` is the main process asking for a
 * sync when the student comes back to the PC or the window.
 */
import type { SyncBackend } from "../services/sync/backend";
import type { DesktopRelay } from "./desktopBridge";

export function desktopRelay(relay: DesktopRelay): SyncBackend {
  return {
    // As the relay's own backend (`services/relay/relayBackend.ts`), which runs behind these calls.
    skipEchoWrites: true,
    newsFirst: true,
    availability: () => relay.availability(),
    list: (since) => relay.list(since),
    read: (file, timeoutMs) => relay.read(file, timeoutMs),
    write: (device, name, text) => relay.write(device, name, text),
    full: (device) => relay.full(device),
    onChange: (listener) => relay.onSyncRequest(() => listener(null)),
    cleanUp: () => relay.cleanUp(),
  };
}
