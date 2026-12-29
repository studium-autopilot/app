/**
 * Test support, imported only by tests: the Windows app's main process as far as the relay goes, against the relay's HTTP-level
 * fake (`relayWorld`): its vault, `mainRelay.ts` over Node's fetch as `http.ts` wraps it (the relay's address swapped for the
 * fake's), the handlers `ipc.ts` registers, and the page's side of them (`DesktopRelay`, `DesktopSecrets`) as the preload hands it
 * over, every argument and answer crossing as a structured clone, as over IPC.
 */
import type { IpcMain } from "electron";
import type { RelayPlatform } from "@studium-autopilot/relay";
import { FAKE_ORIGIN } from "@studium-autopilot/relay/testing";
import type { DesktopRelay, DesktopSecrets } from "@studium-autopilot/bridge";
import type { RelayHttp } from "@studium-autopilot/bridge/relay";
import { RELAY_ORIGIN } from "@studium-autopilot/bridge/relay";
import { relayPlatformForTests, type RelayWorld } from "@studium-autopilot/bridge/testing";
import { CHANNELS } from "../../../channels";
import { registerIpc, type IpcDeps } from "../../ipc";
import { rendererSecrets, type Vault } from "../../store/secrets";
import { mainRelayHttp } from "../http";
import { createMainRelay, type MainRelay } from "../mainRelay";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

export const memoryVault = (): Vault & { entries: Map<string, string> } => {
  const entries = new Map<string, string>();
  return {
    entries,
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => void entries.set(key, value),
    delete: async (key) => void entries.delete(key),
  };
};

export interface MainPc {
  vault: ReturnType<typeof memoryVault>;
  relay: MainRelay;
  /** Every URL the main process asked. */
  asked: string[];
  /** Every relay channel the page called, and what each answered. */
  answers: { channel: string; value: unknown }[];
  call(channel: string, ...args: unknown[]): Promise<unknown>;
  bridgeRelay: DesktopRelay;
  bridgeSecrets: DesktopSecrets;
  /** Whether the PC is online; offline, the main process's fetch fails as Node's does. */
  online: boolean;
  /** What the main process's relay reported through `onError`, in order. */
  errors: unknown[];
}

/** `platform`: the main process's crypto, WebCrypto by default (another is one the self-check refuses). */
export function mainPc(
  world: RelayWorld,
  options: {
    vault?: Vault & { entries: Map<string, string> };
    newDatabase?: boolean;
    http?: RelayHttp;
    platform?: RelayPlatform;
  } = {},
): MainPc {
  const vault = options.vault ?? memoryVault();
  const asked: string[] = [];
  const answers: MainPc["answers"] = [];
  const errors: unknown[] = [];
  const pc = { online: true } as MainPc;
  const toFake = world.fetch(() => pc.online);
  const relay = createMainRelay({
    vault,
    // Node's fetch as the main process passes it, here to the fake in place of the relay's address.
    http:
      options.http ??
      mainRelayHttp(async (url, init) => {
        asked.push(url);
        return (await toFake(url.replace(RELAY_ORIGIN, FAKE_ORIGIN), init as never)) as unknown as Response;
      }),
    dial: world.dial(() => pc.online),
    platform: options.platform ?? relayPlatformForTests,
    clock: world.clock,
    newDatabase: options.newDatabase ?? false,
    onError: (error) => void errors.push(error),
    log: (line) => void world.logs.push(line),
  });
  const handlers = new Map<string, Handler>();
  const deps = {
    secrets: rendererSecrets(vault, "PLACEHOLDER", async () => undefined),
    relay,
    relayFlushed: () => undefined,
  } as Partial<IpcDeps>;
  registerIpc(
    {
      handle: (channel: string, run: Handler) => handlers.set(channel, run),
      on: () => undefined,
    } as unknown as IpcMain,
    deps as IpcDeps,
  );
  const call = async (channel: string, ...args: unknown[]) => {
    // What crosses IPC is a structured clone, both ways.
    const value = structuredClone(
      await handlers.get(channel)?.({ senderFrame: { url: "app://studium/" } }, ...structuredClone(args)),
    );
    if (channel.startsWith("relay:")) answers.push({ channel, value });
    return value;
  };
  const invoke =
    <T>(channel: string) =>
    (...args: unknown[]) =>
      call(channel, ...args) as Promise<T>;
  const bridgeRelay: DesktopRelay = {
    availability: invoke(CHANNELS.relayAvailability),
    list: invoke(CHANNELS.relayList),
    // As the preload sends a file: its three fields only.
    read: (file, timeoutMs) =>
      invoke<never>(CHANNELS.relayRead)({ device: file.device, name: file.name, version: file.version }, timeoutMs),
    write: invoke(CHANNELS.relayWrite),
    full: invoke(CHANNELS.relayFull),
    cleanUp: invoke(CHANNELS.relayCleanUp),
    join: invoke(CHANNELS.relayJoin),
    create: invoke(CHANNELS.relayCreate),
    issueCode: invoke(CHANNELS.relayIssueCode),
    members: invoke(CHANNELS.relayMembers),
    remove: invoke(CHANNELS.relayRemove),
    leave: invoke(CHANNELS.relayLeave),
    deletionsWaiting: invoke(CHANNELS.relayDeletionsWaiting),
    deleteSpace: invoke(CHANNELS.relayDeleteSpace),
    live: invoke(CHANNELS.relayLive),
    // As `main.ts` passes the live line on to the page.
    onLive: (listener) => relay.onLive((state) => listener(structuredClone(state))),
    onSyncRequest: (listener) => relay.onChange(listener),
    onQuitting: () => () => undefined,
  };
  const bridgeSecrets: DesktopSecrets = {
    get: invoke(CHANNELS.secretGet),
    set: invoke(CHANNELS.secretSet),
    delete: invoke(CHANNELS.secretDelete),
  };
  return Object.assign(pc, { vault, relay, asked, answers, call, bridgeRelay, bridgeSecrets, errors });
}
