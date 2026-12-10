/**
 * The Windows app only (docs/desktop.md › Sync relay): the relay's setup steps (`RelayKeeper`) as the page reaches them, each
 * answered by the main process, which runs the same keeper over its own vault and HTTP (`apps/desktop/src/main/relay/`), so S and T
 * never reach the page. What crosses is what the steps answer: outcomes, the device list with its labels, and a code to
 * `issueCode` alone. The main process starts a space through `open` (`desktopCreation.ts`), which every PC can give.
 */
import { RELAY_CONSENT_VERSION, type RelayKeeper } from "../services/relay/keeper";
import type { DesktopRelay } from "./desktopBridge";

export function desktopRelayKeeper(relay: DesktopRelay): RelayKeeper {
  return {
    canCreate: () => true,
    // Only the consent sheets call these, after their "Zustimmen und …": the version they showed goes with them.
    create: (label, switchedOn) => relay.create(label, switchedOn, RELAY_CONSENT_VERSION),
    join: (typed, label, switchedOn) => relay.join(typed, label, switchedOn, RELAY_CONSENT_VERSION),
    issueCode: (label) => relay.issueCode(label),
    members: (since) => relay.members(since),
    remove: (slot) => relay.remove(slot),
    leave: () => relay.leave(),
    deletionsWaiting: () => relay.deletionsWaiting(),
    deleteSpace: () => relay.deleteSpace(),
  };
}
