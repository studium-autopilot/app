/**
 * The sync relay in the main process (docs/desktop.md › Sync relay): the app's own relay backend (`services/relay/relayBackend.ts`)
 * and setup steps (`services/relay/keeper.ts`) run here, over the main process's secrets and its HTTP (`http.ts`), so the space key
 * S and the device token T stay in this process: `relay.space` is read from the DPAPI-sealed vault right before the work that needs
 * it, T goes only into the requests' `Authorization` header, S into no request. The renderer's channels get what `SyncBackend` and
 * the keeper answer (the files' plain text, the space's id as the account, versions, reasons, the device list, a code to the step
 * that asked for one), never a secret. The Windows app starts a space through `open` (`desktopCreation`), its proof of work done
 * here in slices between the process's other tasks, or joins one with a code.
Both are made by the app's `relayDeps`, so the PC's WebCrypto passes the same self-check as every device's platform, once per
process, before either seals or opens anything (docs/relay.md).
 *
 * A space an earlier install left is never taken over silently: when the app's database is new (`store/database.ts`'s
 * `isNewAppDatabase`) its key goes before any relay call runs, and its device waits to be deleted on the server (`cleanUp`), as on
 * the iPhone. Until that clearing worked, no join is taken: the clearing would take the space just joined for the leftover.
 */
import type { Clock } from "@studium-autopilot/core";
import type { RelayPlatform } from "@studium-autopilot/relay";
import { desktopCreation } from "@studium-autopilot/bridge";
import type { LiveDial, RelayHttp } from "@studium-autopilot/bridge/relay";
import { relayDeps } from "@studium-autopilot/bridge/relay";
import { failedWith, type RelayKeeper } from "@studium-autopilot/bridge/relay";
import { relayKeychain } from "@studium-autopilot/bridge/relay";
import type { LiveState, SyncAvailability, SyncFile, SyncList, SyncRead, SyncWrite } from "@studium-autopilot/bridge";
import type { Vault } from "../store/secrets";

export interface MainRelayDeps {
  /** The main process's own vault, the relay's items included (never `rendererSecrets`). */
  vault: Vault;
  http: RelayHttp;
  dial: LiveDial;
  platform: RelayPlatform;
  clock: Clock;
  /** The app's database was new when the app started (`isNewAppDatabase`). */
  newDatabase: boolean;
  /** The vault refused to keep a new member's item (`RelayKeeperDeps.onError`): logged by `main.ts` (`storeFailureName`). */
  onError(error: unknown): void;
  /** The self-check's line (`RelayParts.log`): logged by `main.ts`. */
  log(line: string): void;
}

/** What the relay's channels call (`ipc.ts`), and what the window's close and the idle check ask. */
export interface MainRelay {
  availability(): Promise<SyncAvailability>;
  list(since: number | null): Promise<SyncList>;
  read(file: SyncFile, timeoutMs: number): Promise<SyncRead>;
  write(device: string, name: string, text: string): Promise<SyncWrite>;
  full(device: string): Promise<boolean>;
  cleanUp(): Promise<void>;
  /** Opens or closes the live line; what it says goes to `onChange` and `onLive`. */
  live(on: boolean): Promise<void>;
  onChange(listener: () => void): () => void;
  onLive(listener: (state: LiveState) => void): () => void;
  /** The setup steps (`canCreate` is the page's: always, through `open`). */
  keeper: Omit<RelayKeeper, "canCreate">;
  /** This PC is in a space: only then is there anything to sync or to send before the window closes. */
  inSpace(): Promise<boolean>;
  /** Ends when no upload runs, those that start while it waits included. */
  uploadsDone(): Promise<void>;
}

/** The rest of the process's work before the next slice of a proof of work: the window and every channel stay answered. */
const nextTurn = () => new Promise<void>((resolve) => setImmediate(resolve));

/** The vault's item with the space (`services/relay/keychain.ts`), which nothing here reads while a leftover is still in it. */
const SPACE_ITEM = "relay.space";

export function createMainRelay(deps: MainRelayDeps): MainRelay {
  // Clearing the leftover writes the vault, which Windows can refuse for a moment (a scanner holding the file while it is renamed).
  // Until a clearing worked no call sees the space, and each call tries again first, so a refused write never lets it be used.
  let leftover = deps.newDatabase;
  let clearing: Promise<void> | null = null;
  const cleared = (): Promise<void> => {
    if (!leftover) return Promise.resolve();
    clearing ??= relayKeychain(deps.vault)
      .markForDeletion()
      .then(
        () => void (leftover = false),
        () => undefined,
      )
      .finally(() => (clearing = null));
    return clearing;
  };
  void cleared();
  const secrets: Vault = {
    get: async (key) => (leftover && key === SPACE_ITEM ? null : deps.vault.get(key)),
    set: (key, value) => deps.vault.set(key, value),
    delete: (key) => deps.vault.delete(key),
  };
  const keychain = relayKeychain(secrets);
  const { http, dial, platform, clock, onError, log } = deps;
  const { relay: backend, relaySetup: keeper } = relayDeps({
    http,
    dial,
    platform,
    secrets,
    clock,
    creation: desktopCreation(platform, nextTurn),
    onError,
    log,
  });
  const uploads = new Set<Promise<unknown>>();
  const after =
    <A extends unknown[], R>(work: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      await cleared();
      return work(...args);
    };

  return {
    availability: after(() => backend.availability()),
    list: after((since: number | null) => backend.list(since)),
    read: after((file: SyncFile, timeoutMs: number) => backend.read(file, timeoutMs)),
    write(device, name, text) {
      const upload = after(() => backend.write(device, name, text))();
      uploads.add(upload);
      const done = () => void uploads.delete(upload);
      upload.then(done, done);
      return upload;
    },
    full: after((device: string) => backend.full(device)),
    cleanUp: after(async () => {
      await backend.cleanUp?.();
    }),
    live: after(async (on: boolean) => backend.live?.(on)),
    onChange: (listener) => backend.onChange(() => listener()),
    onLive: (listener) => backend.onLive?.(listener) ?? (() => undefined),
    keeper: {
      // As a join: a leftover not cleared yet would be cleared over the space just made.
      create: after(async (label: string, switchedOn: boolean) =>
        leftover ? failedWith("broken") : keeper.create(label, switchedOn),
      ),
      join: after(async (typed: string, label: string, switchedOn: boolean) =>
        leftover ? failedWith("broken") : keeper.join(typed, label, switchedOn),
      ),
      issueCode: after((label: string) => keeper.issueCode(label)),
      members: after((since: number | null) => keeper.members(since)),
      remove: after((slot: string) => keeper.remove(slot)),
      // A leftover the vault hasn't let go yet is the clearing's: leaving now would drop its item without queuing its device.
      leave: after(async () => (leftover ? undefined : keeper.leave())),
      deletionsWaiting: after(() => keeper.deletionsWaiting()),
      deleteSpace: after(() => keeper.deleteSpace()),
    },
    inSpace: after(async () => (await keychain.space()) !== null),
    async uploadsDone() {
      while (uploads.size > 0) await Promise.allSettled([...uploads]);
    },
  };
}
