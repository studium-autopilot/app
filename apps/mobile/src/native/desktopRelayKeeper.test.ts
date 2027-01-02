/**
 * The Windows app in the student's sync, as its deps wire it (`createDesktopDeps`): the store over the page's side of the main
 * process's channels, the main process's own keeper and backend behind them, against the relay's fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mainPc } from "../../../desktop/src/main/relay/testing/mainPc";
import { relayKeychain } from "../services/relay/keychain";
import { closeStores, relayStore, restart, type RelayStore } from "../services/relay/testing/relayStores";
import { relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";
import type { AppStoreDeps } from "../services/runtime";
import type { DesktopBridge } from "./desktopBridge";
import { createDesktopDeps } from "./desktopDeps";
import { desktopSecrets } from "./desktopSecrets";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  await closeStores();
  vi.useRealTimers();
});

const todos = (device: RelayStore) =>
  device.store
    .getSnapshot()
    .todos.map((todo) => todo.text)
    .sort();
const relay = (device: RelayStore) => device.store.getSnapshot().settings.relay;

async function pcStore(world: RelayWorld) {
  const main = mainPc(world);
  const { relay: backend, relaySetup } = createDesktopDeps(
    {} as AppStoreDeps,
    { relay: main.bridgeRelay, secrets: main.bridgeSecrets } as DesktopBridge,
  );
  if (!backend || !relaySetup) throw new Error("the Windows app has no relay");
  const deps = { secrets: () => desktopSecrets(main.bridgeSecrets), relay: { relay: backend, relaySetup } };
  return { main, pc: await relayStore(world, deps), deps };
}

describe("the Windows app in the student's sync", () => {
  it("sends nothing before the consent, even with a space's key in the vault", async () => {
    const world = await relayWorld();
    const { main, pc } = await pcStore(world);
    // The app ended between keeping the key and switching on: only the switch stands between the student's data and the server.
    await world.connect(main.vault);
    await pc.store.actions.study.addTodo({ text: "Nur hier" });
    await pc.store.foreground();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    await pc.store.background();
    await pc.store.sync();
    expect(main.asked).toEqual([]);
    expect(relay(pc)).toMatchObject({ supported: true, canCreate: true, on: false });
  });

  it("sets up alone, and a phone with data of its own joins: both end with everything, after an offline change and a restart too", async () => {
    const world = await relayWorld();
    const { main, pc, deps } = await pcStore(world);
    await pc.store.actions.study.addTodo({ text: "PC" });
    expect(await pc.store.actions.relay.setUpRelay("Windows-PC")).toEqual({ kind: "ok" });
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
    await pc.store.sync();

    const phone = await relayStore(world);
    await phone.store.actions.study.addTodo({ text: "Telefon" });
    const issued = await pc.store.actions.relay.issueRelayCode("Windows-PC");
    expect(await phone.store.actions.relay.joinRelay(issued.kind === "code" ? issued.code : "", "iPhone")).toEqual({
      kind: "joined",
      by: "Windows-PC",
    });
    await phone.store.sync();
    main.online = false;
    await pc.store.actions.study.addTodo({ text: "PC offline" });
    await pc.store.sync();
    expect(relay(pc).problem).toBe("offline");

    // The app starts again over the same database and vault.
    main.online = true;
    const again = await restart(world, pc, undefined, deps);
    await again.store.sync();
    await phone.store.sync();
    expect([todos(again), todos(phone)]).toEqual([
      ["PC", "PC offline", "Telefon"],
      ["PC", "PC offline", "Telefon"],
    ]);
  });

  it("deletes everything on the server and keeps the student's data on the PC", async () => {
    const world = await relayWorld();
    const { main, pc } = await pcStore(world);
    await pc.store.actions.study.addTodo({ text: "Bleibt" });
    await pc.store.actions.relay.setUpRelay("Windows-PC");
    await pc.store.sync();
    expect(await pc.store.actions.relay.deleteRelayOnServer()).toEqual({ kind: "ok" });
    expect([relay(pc).on, await relayKeychain(main.vault).space(), todos(pc)]).toEqual([false, null, ["Bleibt"]]);
    // A space without an attested device loses its devices at once, its files at the janitor's next run.
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toEqual([]);
    await world.fake.cron(false);
    expect([await world.fake.rows("SELECT id FROM relay_space"), await world.fake.objects()]).toEqual([[], []]);
  });
});
