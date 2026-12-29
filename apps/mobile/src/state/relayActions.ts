/**
 * The relay's actions (`state/relay.ts`, `services/relay/`), which `createAppStore` spreads into its own. Every step that changes
 * the space this device holds runs while no sync of either backend runs and with the relay's scheduled sync cleared
 * (`SyncWork.exclusive`), so no sync writes marks of a space it left, nor reads with a space it is replacing. A step that joins
 * this device to a space syncs right after; a device without a student yet (the Windows app's welcome) waits for that sync up to
 * 10 s, as a launch does, so a profile the other devices hold skips the first start.
 */
import type { Runtime } from "../services/runtime";
import { relayMembers, issueRelayCode, removeRelayDevice } from "../services/relay/devices";
import {
  agreeToPages,
  deleteRelayOnServer,
  joinRelay,
  reconnectRelay,
  setUpRelay,
  turnRelayOff,
} from "../services/relay/setup";
import type { Act } from "./learningActions";
import type { RelayActions } from "./relay";
import type { SyncWork } from "./syncWork";
import { FIRST_SYNC_WAIT_MS, within } from "./within";

export function relayActions(act: Act, sync: SyncWork): RelayActions {
  /** After a step that joined: the first sync, in the foreground; nothing waits for it. */
  const synced = <R extends { kind: string }>(r: Runtime, outcome: R): R => {
    if (outcome.kind === "ok" || outcome.kind === "joined") void sync.run(r);
    return outcome;
  };
  /** A step that changes the space: with no sync running or scheduled. */
  const alone = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) =>
    act((r: Runtime, ...args: A) => sync.exclusive(() => work(r, ...args)));
  return {
    agreeToPages: act(async (r) => {
      await sync.exclusive(() => agreeToPages(r));
      void sync.run(r);
    }),
    setUpRelay: act(async (r, label) => synced(r, await sync.exclusive(() => setUpRelay(r, label)))),
    joinRelay: act(async (r, code, label) => {
      const joined = await sync.exclusive(() => joinRelay(r, code, label));
      if (joined.kind === "joined" && !r.user.onboarded) await within(sync.run(r), FIRST_SYNC_WAIT_MS);
      else synced(r, joined);
      return joined;
    }),
    issueRelayCode: act((r, label) => issueRelayCode(r, label)),
    relayDevices: act((r, since) => relayMembers(r, since)),
    removeRelayDevice: alone((r, slot) => removeRelayDevice(r, slot)),
    turnRelayOff: alone(async (r) => {
      const outcome = await turnRelayOff(r);
      // Clears a sync still scheduled.
      await sync.setOn(r, false);
      return outcome;
    }),
    reconnectRelay: act(async (r, label) => synced(r, await sync.exclusive(() => reconnectRelay(r, label)))),
    deleteRelayOnServer: alone((r) => deleteRelayOnServer(r)),
  };
}
