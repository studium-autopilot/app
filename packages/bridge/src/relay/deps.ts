/**
 * What the relay needs from the platform: HTTP to its routes only (`native/relayHttp.ts`), the crypto of its formats, the Keychain
 * and a clock for the sync (`relayBackend.ts`) and the setup steps (`keeper.ts`), and the proof that starts a space
 * (`CreationProof`). One place makes both from the same parts, so the sync and the setup steps read one Keychain and send through
 * one HTTP, on the iPhone, iPad and Android as in the Windows main process (`apps/desktop/src/main/relay/mainRelay.ts`).
 *
 * Both run only over a platform that passed the self-check (`checkPlatform`, docs/relay.md), run once when they
 * are made: a platform that seals or opens a format unlike the other device kinds would write files nobody else reads and read
 * none of theirs, without a sign. On a mismatch the relay is `unavailable` and every step that seals or opens answers
 * `unsupported`, before anything is sent; leaving and deleting, which neither seal nor open, still go.
 */
import type { Clock } from "@studium-autopilot/core";
import { checkPlatform, type CreationProof, type RelayPlatform } from "@studium-autopilot/relay";
import type { SecretStore } from "../secretStore";
import type { LiveDial } from "./live";
import type { RelayHttp } from "./relayHttp";
import type { SyncBackend } from "../syncBackend";
import { failedWith, relayKeeper, type RelayKeeper } from "./keeper";
import { relayBackend } from "./relayBackend";

export interface RelayParts {
  http: RelayHttp;
  /** Opens the live channel by the platform's WebSocket (`relayLiveDial`). */
  dial?: LiveDial;
  platform: RelayPlatform;
  /**
   * How this device proves it may start a space, its platform's (App Attest on iPhone and iPad, made in `native/`); one without a
   * gate only joins with a code.
   */
  creation: CreationProof;
  secrets: SecretStore;
  clock: Clock;
  /** A failure of the secret store in the setup steps (`RelayKeeperDeps.onError`). */
  onError(error: unknown): void;
  /** The self-check's one line, `relay self-check ok` or the step that differed; never bytes. Required, as `onError` is. */
  log(line: string): void;
}

/** The self-check's verdict for the process: `works` waits for it, `failed` says whether it has come and was a mismatch. */
interface Checked {
  works(): Promise<boolean>;
  failed(): boolean;
}

function selfCheck(platform: RelayPlatform, log: (line: string) => void): Checked {
  let failed = false;
  // Started now, so the verdict is in before the student can tap anything that reads `canCreate`.
  const verdict = checkPlatform(platform).then((check) => {
    failed = check.kind === "failed";
    log(check.kind === "ok" ? "relay self-check ok" : `relay self-check failed: ${check.step}`);
    return !failed;
  });
  return { works: () => verdict, failed: () => failed };
}

/** The sync through a platform that failed: nothing is listed, read or written, so no file goes out and no mark moves. */
function checkedBackend(backend: SyncBackend, checked: Checked): SyncBackend {
  const { live } = backend;
  return {
    ...backend,
    ...(live ? { live: (on: boolean) => void checked.works().then((works) => live(on && works)) } : {}),
    availability: async () => ((await checked.works()) ? backend.availability() : { kind: "unavailable" }),
    list: async (since) => ((await checked.works()) ? backend.list(since) : { kind: "unavailable" }),
    read: async (file, timeoutMs) => ((await checked.works()) ? backend.read(file, timeoutMs) : { kind: "pending" }),
    write: async (device, name, text) =>
      (await checked.works()) ? backend.write(device, name, text) : { kind: "failed" },
  };
}

/** The setup steps through a platform that failed: none that seals or opens (a space, a code, a join, the labels) runs. */
function checkedKeeper(keeper: RelayKeeper, checked: Checked): RelayKeeper {
  const unsupported = failedWith("unsupported");
  return {
    ...keeper,
    canCreate: () => !checked.failed() && keeper.canCreate(),
    create: async (label, switchedOn) => ((await checked.works()) ? keeper.create(label, switchedOn) : unsupported),
    join: async (typed, label, switchedOn) =>
      (await checked.works()) ? keeper.join(typed, label, switchedOn) : unsupported,
    issueCode: async (label) => ((await checked.works()) ? keeper.issueCode(label) : unsupported),
    members: async (since) => ((await checked.works()) ? keeper.members(since) : unsupported),
  };
}

/** The relay's two deps for the store: the backend the sync runs and the setup steps (`AppStoreDeps.relaySetup`). */
export function relayDeps(parts: RelayParts): { relay: SyncBackend; relaySetup: RelayKeeper } {
  const { http, dial, platform, creation, secrets, clock, onError, log } = parts;
  const checked = selfCheck(platform, log);
  return {
    relay: checkedBackend(relayBackend({ http, platform, secrets, clock, ...(dial ? { dial } : {}) }), checked),
    relaySetup: checkedKeeper(relayKeeper({ http, platform, secrets, clock, creation, onError }), checked),
  };
}
