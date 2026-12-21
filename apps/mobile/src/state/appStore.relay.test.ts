/**
 * The app store with the relay as its second backend, on the relay's HTTP-level fake: a new device skips its first start, demo
 * mode sends nothing, S and T reach neither the database nor the snapshot nor a log, and a relay item an earlier install left
 * is deleted on the server and never used.
 */
import type { SpaceSecret } from "@studium-autopilot/relay";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { relayKeychain } from "../services/relay/keychain";
import { holdsBytes, holdsSecret, logText, tokenSecrets } from "../services/relay/testing/leaks";
import { relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";
import { setSync } from "../services/sync/runSync";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const open: AppStoreHandle[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

interface RelayStore {
  env: TestEnvironment;
  store: AppStoreHandle;
  space: SpaceSecret | null;
  online: boolean;
  /** The requests this device sent. */
  sent(): string[];
}

/** A device already in the space with its relay on (set up before this launch, as R4's setup will), or a new install. */
async function relayStore(
  world: RelayWorld,
  seed: number,
  setUp = true,
  env = createTestEnvironment(),
): Promise<RelayStore> {
  let space: SpaceSecret | null = null;
  if (setUp) {
    const { rt } = await raceDevice(seed, world.clock, env);
    space = await world.connect(env.secrets);
    await setSync(rt, "relay", { on: true });
    await closeRuntime(rt);
  }
  const device: RelayStore = {
    env,
    space,
    online: true,
    store: undefined as unknown as AppStoreHandle,
    sent: () =>
      world.sent
        .filter((request) => space !== null && request.headers.authorization?.endsWith(space.token))
        .map((request) => request.method),
  };
  device.store = createAppStore({ ...env.deps(world.clock), relay: world.backend(env.secrets, () => device.online) });
  open.push(device.store);
  return device;
}

const todos = (store: AppStoreHandle) => store.getSnapshot().todos.map((todo) => todo.text);
const bearer = (space: SpaceSecret | null) => `Bearer ${space?.space}.${space?.slot}.${space?.token}`;

describe("the store with the relay", () => {
  it("brings a new device the student's data before its first start; demo mode sends nothing; leaving it brings the data back", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world, 11);
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.study.addTodo({ text: "Echte Aufgabe" });
    await phone.store.sync();
    const mac = await relayStore(world, 37);
    await mac.store.ready;
    expect([mac.store.getSnapshot().onboarded, todos(mac.store)]).toEqual([true, ["Echte Aufgabe"]]);
    expect(mac.store.getSnapshot().settings.relay).toMatchObject({ on: true, problem: null });

    // An iPad offline at its launch, so nothing merged: then the demo.
    const ipad = await relayStore(world, 23);
    ipad.online = false;
    await ipad.store.ready;
    expect(await ipad.store.actions.account.saveUniLogin("demo", "x")).toBe("demo");
    ipad.online = true;
    const before = ipad.sent().length;
    await ipad.store.sync();
    await ipad.store.foreground();
    await ipad.store.actions.study.addTodo({ text: "Im Demo" });
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    await ipad.store.background();
    expect(ipad.sent().length).toBe(before);
    await ipad.store.actions.account.removeUniLogin();
    await ipad.store.sync();
    expect([ipad.store.getSnapshot().demo, todos(ipad.store)]).toEqual([false, ["Echte Aufgabe"]]);
  });

  it("keeps S and T out of the database, the snapshot and every log, refusals included", async () => {
    const world = await relayWorld();
    const logged: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const)
      vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args));
    const phone = await relayStore(world, 11);
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.study.addTodo({ text: "Echte Aufgabe" });
    await phone.store.sync();
    const pad = await relayStore(world, 23);
    await pad.store.ready;
    // Every refusal the store meets: the relay off for a while, then this device removed.
    await world.brake(3);
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.relay.problem).toBe("paused");
    world.clock.advance(12 * 3_600_000);
    await world.brake(0);
    await world.fake.fetch(`${world.fake.origin}/v1/sync/devices/${phone.space?.slot}`, {
      method: "DELETE",
      headers: { authorization: bearer(pad.space) },
    });
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.relay.problem).toBe("removed");
    const snapshot = JSON.stringify(phone.store.getSnapshot());
    await phone.store.close();
    open.splice(open.indexOf(phone.store), 1);
    const secrets: (Uint8Array | string)[] = [
      world.key,
      ...tokenSecrets(phone.space!.token),
      ...tokenSecrets(pad.space!.token),
    ];
    const files = ["app.db", "app.db-wal", "search.db"]
      .map((name) => `${phone.env.root}/${name}`)
      .filter((path) => existsSync(path));
    expect(files.length).toBeGreaterThan(0);
    for (const path of files) {
      const bytes = new Uint8Array(readFileSync(path));
      for (const secret of secrets) {
        expect(holdsBytes(bytes, typeof secret === "string" ? new TextEncoder().encode(secret) : secret), path).toBe(
          false,
        );
        expect(holdsSecret(new TextDecoder("latin1").decode(bytes), secret), path).toBe(false);
      }
    }
    // Every logged value whole: objects and arrays deep, bytes as numbers, errors with their cause (`logText`).
    const logs = [snapshot, ...logged, ...phone.env.errors, ...world.fake.logs]
      .map((value) => logText(value))
      .join("\n");
    for (const secret of secrets) expect(holdsSecret(logs, secret)).toBe(false);
    expect(phone.env.errors).toEqual([]);
  });

  it("deletes on the server a relay device an earlier install left in the Keychain, and never syncs with it", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world, 11);
    await phone.store.ready;
    // The app deleted and installed again: the Keychain kept the old install's item, the database is new.
    const env = createTestEnvironment();
    const left = await world.connect(env.secrets);
    const devices = async () =>
      (
        (await (
          await world.fake.fetch(`${world.fake.origin}/v1/sync/files`, {
            headers: { authorization: bearer(phone.space) },
          })
        ).json()) as { devices: unknown[] }
      ).devices;
    expect(await devices()).toHaveLength(2);
    const reinstalled = await relayStore(world, 23, false, env);
    await reinstalled.store.ready;
    // At launch (in the foreground), and again at the next foreground: once deleted, nothing more goes.
    await vi.waitFor(async () => expect(await devices()).toHaveLength(1));
    await reinstalled.store.foreground();
    await reinstalled.store.sync();
    await reinstalled.store.close();
    open.splice(open.indexOf(reinstalled.store), 1);
    const sent = world.sent
      .filter((request) => request.headers.authorization?.endsWith(left.token))
      .map((request) => `${request.method} ${new URL(request.url).pathname}`);
    expect(sent).toEqual([`DELETE /v1/sync/devices/${left.slot}`]);
    const keychain = relayKeychain(env.secrets);
    expect([
      await keychain.space(),
      await keychain.pendingDeletions(),
      reinstalled.store.getSnapshot().settings.relay.on,
    ]).toEqual([null, [], false]);
  });
});
