/**
 * The relay's setup steps on the side that holds the space's secrets: the Keychain item
 * `relay.space` with S and T, and every request made with them. On the iPhone and iPad this runs in the app over the Keychain and
 * `native/relayHttp.ts`; in the Windows app it runs in the main process over its vault and HTTP (`apps/desktop/src/main/relay/`),
 * and the page reaches it through channels (`native/desktopRelayKeeper.ts`), so S and T never reach the page. What it answers
 * carries neither: outcomes, the device list with labels, and a code only to the step that asked for one.
 * - A new member's item is kept before anything else goes with it; if it can't be kept, the new slot is deleted again.
 * - Nothing is sent while the server paused every request or no longer knows this device, and every refusal is kept for its
 *   scope until its `retry-after` (`answers.ts`), so the sync and these steps obey it alike.
 * - The switch, the consent and what Einstellungen shows are the device values', kept by the caller (`setup.ts`, `devices.ts`).
 */
import { OPEN_KIND } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import {
  claimJoin,
  createSpace,
  deleteSpace,
  holds,
  issueJoin,
  listMembers,
  removeMember,
  sendLabel,
  type ClientDeps,
  type CreationProof,
  type Member,
  type RelayPlatform,
  type SetupFailed,
  type SpaceSecret,
} from "@studium-autopilot/relay";
import type { SecretStore } from "../secretStore";
import type { RelayHttp } from "./relayHttp";
import { obeyRefusal } from "./answers";
import { relayFailureOf, tracedGates, type RelayFailure } from "./failure";
import { relayKeychain, type RelayStanding } from "./keychain";

/** Why a step didn't run or didn't work, as the app names it (`failure.ts`). */
export type { RelayFailure };

export type Failed = { kind: "failed"; reason: RelayFailure };
export type RelayOutcome = { kind: "ok" } | Failed;
export type JoinOutcome = { kind: "joined"; by: string | null } | Failed;
/** `held`: a space held while the switch is on, kept and nothing sent. */
export type CreateOutcome = { kind: "created" } | { kind: "held" } | Failed;
export type CodeOutcome = { kind: "code"; code: string; expiresAt: number } | Failed;
export type MembersOutcome = { kind: "members"; seq: number; members: Member[] } | { kind: "unchanged" } | Failed;
/** `self`: the device removed was this one, which then holds no space. */
export type RemoveOutcome = { kind: "removed"; self: boolean } | Failed;

export const failedWith = (reason: RelayFailure): Failed => ({ kind: "failed", reason });

/**
 * The consent's version (`screens/settings/relayText.ts`), kept in the device value `relay` (`setup.ts`); raise it with a part a
 * student who agreed before must be told of. The Windows app's main process takes a join only with this version
 * (`apps/desktop/src/main/wire.ts`).
 * 2 since it names the student's own pages, which may hold health data (Philip, 29.12.2026).
 */
export const RELAY_CONSENT_VERSION = 2;
/** The consent's version since it names the student's own pages: a device that agreed to an older one sends none (`syncFiles.ts`). */
export const RELAY_PAGES_CONSENT_VERSION = 2;

export interface RelayKeeper {
  /** This device can start a space (its `CreationProof` has a gate); without one, only a code joins it to one. */
  canCreate(): boolean;
  /**
   * A new space with this device in it, its label sent. `switchedOn`: the device values' switch; an item held while it is on and
   * the server still knows it is kept (`held`, nothing sent), any other goes first, its device queued for deletion.
   */
  create(label: string, switchedOn: boolean): Promise<CreateOutcome>;
  /** Joins the space whose code was typed, its label sent; `by` names the device whose code it was. `switchedOn` as for `create`. */
  join(typed: string, label: string, switchedOn: boolean): Promise<JoinOutcome>;
  /** A code under which this device leaves S, its space and its label for 10 minutes. */
  issueCode(label: string): Promise<CodeOutcome>;
  /** The devices in the space; `since` the number of the list the caller holds (null: a full one). */
  members(since: number | null): Promise<MembersOutcome>;
  /** The device in `slot` can no longer sync; this device's own leaves the space (the last one's deletes it). */
  remove(slot: string): Promise<RemoveOutcome>;
  /** The item goes at once; its device waits in `relay.delete` to be deleted on the server (`SyncBackend.cleanUp`). */
  leave(): Promise<void>;
  /** A device still waits to be deleted on the server. */
  deletionsWaiting(): Promise<boolean>;
  /** Deletes the space this device holds on the server; `ok` also when it was gone already (removed, or it ran out). */
  deleteSpace(): Promise<RelayOutcome>;
  /**
   * "Alle Geräte trennen und neu verbinden": a new space first, then the one held is deleted on the server, so a failed setup
   * leaves the old one working. Where the old one's deletion fails, its device waits in `relay.delete` instead. A keeper without
   * it (the Windows app's) deletes first, then sets up (`setup.ts`).
   */
  reconnect?(label: string): Promise<RelayOutcome>;
}

export interface RelayKeeperDeps {
  /** HTTP to the relay only (`native/relayHttp.ts`). */
  http: RelayHttp;
  platform: RelayPlatform;
  /** Where `relay.space`, `relay.standing` and `relay.delete` live: the Keychain, or the Windows main process's vault. */
  secrets: SecretStore;
  clock: Clock;
  /** How this device proves it may start a space, or why it can't (`noCreation`: only a code joins it to one). */
  creation: CreationProof;
  /**
   * A failure of the secret store while keeping a new member's item (never with the item): the slot is deleted again and the step
   * answers `broken`, so this is the only place it shows. Required, so no platform's wiring drops it.
   */
  onError(error: unknown): void;
}

/**
 * A secret store's failure as a log may name it: the error's kind and system code (`EPERM`), never its message, which could quote
 * what was being written.
 */
export function storeFailureName(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]{0,39}$/.test(code) ? `${name} ${code}` : name;
}

interface Held {
  space: SpaceSecret;
  standing: RelayStanding;
}

export function relayKeeper(deps: RelayKeeperDeps): RelayKeeper {
  const keychain = relayKeychain(deps.secrets);
  const client: ClientDeps = { http: deps.http, platform: deps.platform };
  const now = () => deps.clock.now();
  /** A client step's failure as the app names it; `gate`: the kind whose proof this device couldn't give. */
  const relayFailure = (failure: SetupFailed, gate: string | null = null): Failed =>
    failedWith(relayFailureOf(deps.platform, failure, gate));
  const canCreate = () => deps.creation.creation().kind === "gate";
  /** This device's attested gate, which it attests itself with as it joins (an `open` space's limits go); none for `open` alone. */
  const attestedGate = () => {
    const creation = deps.creation.creation();
    return creation.kind === "gate" && creation.gate.kind !== OPEN_KIND ? creation.gate : undefined;
  };

  const held = async (): Promise<Held | null> => {
    const space = await keychain.space();
    return space ? { space, standing: await keychain.standing(space) } : null;
  };
  /** Why nothing may be sent for `state` now: the server no longer knows it, or paused every request; null when it may. */
  const blocked = (state: Held): "removed" | "paused" | null =>
    state.standing.removed ? "removed" : holds(state.standing.pausedUntil, now()) ? "paused" : null;
  /** The space held, when something may be sent with it; else why not. */
  const usable = async (): Promise<Held | Failed> => {
    const state = await held();
    if (!state) return failedWith("no-key");
    const refused = blocked(state);
    return refused ? failedWith(refused) : state;
  };
  /** Keeps what a refused answer asks for, as the sync does, and names the failure. */
  const obeyed = async (state: Held, failure: SetupFailed): Promise<Failed> => {
    if (failure.answer)
      await obeyRefusal(
        keychain,
        deps.platform,
        { credential: state.space, standing: state.standing },
        failure.answer,
        now(),
      );
    return relayFailure(failure);
  };

  /**
   * An item the server no longer knows (removed, its space deleted or run out), or one held while the switch is off (the app ended
   * between keeping it and switching on), goes before a new one: its deletion is queued.
   */
  const clearStale = async (switchedOn: boolean): Promise<"clear" | "held"> => {
    const state = await held();
    if (!state) return "clear";
    if (switchedOn && !state.standing.removed) return "held";
    await keychain.markForDeletion();
    return "clear";
  };
  /** Keeps a new member's item, then sends its label; false when the store refused (the slot is deleted again). */
  const keep = async (space: SpaceSecret, label: string): Promise<boolean> => {
    try {
      await keychain.saveSpace(space);
    } catch (error) {
      deps.onError(error);
      await removeMember(client, space, space.slot).catch(() => undefined);
      return false;
    }
    // The label only names this device in the list; the space works without it.
    await sendLabel(client, space, label);
    return true;
  };

  return {
    canCreate,
    async create(label, switchedOn) {
      const creation = deps.creation.creation();
      if (creation.kind !== "gate") return failedWith(creation.reason);
      if ((await clearStale(switchedOn)) === "held") return { kind: "held" };
      const gates = tracedGates(creation.gate, creation.fallback);
      const made = await createSpace(client, gates.gate, gates.fallback);
      if (made.kind !== "created") return relayFailure(made, gates.failed());
      return (await keep(made.space, label)) ? { kind: "created" } : failedWith("broken");
    },
    async join(typed, label, switchedOn) {
      if ((await clearStale(switchedOn)) === "held") return failedWith("broken");
      const claimed = await claimJoin(client, typed, attestedGate());
      if (claimed.kind !== "joined") return relayFailure(claimed);
      return (await keep(claimed.space, label)) ? { kind: "joined", by: claimed.by } : failedWith("broken");
    },
    async issueCode(label) {
      const state = await usable();
      if ("kind" in state) return state;
      const issued = await issueJoin(client, state.space, label);
      return issued.kind === "code" ? issued : obeyed(state, issued);
    },
    async members(since) {
      const state = await usable();
      if ("kind" in state) return state;
      const listed = await listMembers(client, state.space, since);
      return listed.kind === "failed" ? obeyed(state, listed) : listed;
    },
    async remove(slot) {
      const state = await usable();
      if ("kind" in state) return state;
      const removed = await removeMember(client, state.space, slot);
      if (removed.kind !== "done") return obeyed(state, removed);
      const self = slot === state.space.slot;
      if (self) await keychain.forgetSpace();
      return { kind: "removed", self };
    },
    leave: () => keychain.markForDeletion(),
    deletionsWaiting: async () => (await keychain.pendingDeletions()).length > 0,
    async deleteSpace() {
      const state = await held();
      if (!state) return failedWith("no-key");
      if (blocked(state) === "paused") return failedWith("paused");
      if (!state.standing.removed) {
        const deleted = await deleteSpace(client, state.space);
        if (deleted.kind !== "done" && deleted.reason !== "removed") return obeyed(state, deleted);
      }
      await keychain.forgetSpace();
      return { kind: "ok" };
    },
    async reconnect(label) {
      const creation = deps.creation.creation();
      if (creation.kind !== "gate") return failedWith(creation.reason);
      const old = await held();
      if (old && blocked(old) === "paused") return failedWith("paused");
      const gates = tracedGates(creation.gate, creation.fallback);
      const made = await createSpace(client, gates.gate, gates.fallback);
      if (made.kind !== "created") return relayFailure(made, gates.failed());
      if (old && !old.standing.removed) {
        const deleted = await deleteSpace(client, old.space);
        const gone = deleted.kind === "done" || deleted.reason === "removed";
        if (!gone && deleted.answer)
          await obeyRefusal(
            keychain,
            deps.platform,
            { credential: old.space, standing: old.standing },
            deleted.answer,
            now(),
          );
        // The old space's deletion failed: its device waits to be deleted on the server, as a switch turned off does.
        if (!gone) await keychain.markForDeletion();
      }
      return (await keep(made.space, label)) ? { kind: "ok" } : failedWith("broken");
    },
  };
}
