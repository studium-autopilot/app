/**
 * The Windows app only (docs/desktop.md › Sync relay): our relay as the renderer's `SyncBackend`, each call answered by the main
 * process, which holds the space key S and the device token T, seals and opens the files and sends the requests
 * (`apps/desktop/src/main/relay/`). What crosses is what the sync works with: the files' plain text, the listing, versions and
 * reasons; S and T never do. The live line is the main process's too: its word of a change, and its own asking for a sync when the
 * student comes back to the PC or the window, both come through `onChange`.
 */
import type { SyncBackend } from "./syncBackend";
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
    live: (on) => void relay.live(on).catch(() => undefined),
    onLive: (listener) => relay.onLive(listener),
    cleanUp: () => relay.cleanUp(),
  };
}
