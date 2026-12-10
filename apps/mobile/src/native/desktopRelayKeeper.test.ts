/**
 * The Windows app joining the student's devices and managing them, as the student does it: the store's relay actions over the
 * page's side of the main process's channels (`desktopRelayKeeper`, `desktopRelay`), the main process's keeper and backend over
 * its own vault, against the relay's HTTP-level fake (the server itself, held to the Worker by the contract test). The phone is the
 * app on an iPhone with App Attest (the fake's stand-in), which sets the sync up and gives the codes; or a PC sets it up through
 * `open`, and another PC (a second Windows profile) joins it, with no iPhone at all.
 */
import { authorizationOf } from "@studium-autopilot/relay";
import { afterEach, describe, expect, it } from "vitest";
import { mainPc, type MainPc } from "../../../desktop/src/main/relay/testing/mainPc";
import { openNodeDb } from "../data/testing/nodeDb";
import { relayKeychain } from "../services/relay/keychain";
import { RELAY_ORIGIN } from "../services/relay/relayBackend";
import { closeStores, relayStore, type RelayStore } from "../services/relay/testing/relayStores";
import { relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";
import { desktopRelay } from "./desktopRelay";
import { desktopRelayKeeper } from "./desktopRelayKeeper";
import { desktopSecrets } from "./desktopSecrets";

afterEach(() => closeStores());

const todos = (device: RelayStore) => device.store.getSnapshot().todos.map((todo) => todo.text).sort();
const relay = (device: RelayStore) => device.store.getSnapshot().settings.relay;

/**
 * The Windows app: its main process (`mainPc`) and a store whose relay deps are the page's side of those channels and whose secrets
 * are the renderer's (`desktopSecrets`, which can't name the relay's items). `onboard`: the first start done (by default not: a
 * fresh install at the welcome).
 */
async function pcStore(world: RelayWorld, options: { onboard?: boolean } = {}): Promise<{ main: MainPc; pc: RelayStore }> {
  const main = mainPc(world);
  const pc = await relayStore(world, {
    secrets: () => desktopSecrets(main.bridgeSecrets),
    relay: { relay: desktopRelay(main.bridgeRelay), relaySetup: desktopRelayKeeper(main.bridgeRelay) },
    onboard: options.onboard ?? false,
  });
  return { main, pc };
}

/** A phone with the sync set up; `code()` gives a new code for another device. */
async function phoneOf(world: RelayWorld) {
  const phone = await relayStore(world);
  expect(await phone.store.actions.setUpRelay("iPhone")).toEqual({ kind: "ok" });
  const code = async () => {
    const issued = await phone.store.actions.issueRelayCode("iPhone");
    if (issued.kind !== "code") throw new Error(`no code: ${issued.reason}`);
    return issued.code;
  };
  return { phone, code };
}

/** What the PC's own database keeps of the relay (the device value `relay`). */
async function relayValue(device: RelayStore): Promise<{ on: boolean; consent: { version: number } | null }> {
  const db = openNodeDb(device.env.dbPath);
  try {
    const row = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = 'relay'", []);
    return JSON.parse(row?.value ?? "{}") as { on: boolean; consent: { version: number } | null };
  } finally {
    await db.close();
  }
}

describe("the Windows app in the student's sync", { timeout: 60_000 }, () => {
  it("joins from the welcome with the phone's code: claims, labels itself, keeps the consent, skips a finished first start, syncs both ways", async () => {
    const world = await relayWorld();
    const { phone, code } = await phoneOf(world);
    await phone.store.actions.addTodo({ text: "Vom Telefon" });
    await phone.store.sync();
    const { main, pc } = await pcStore(world);
    expect(pc.store.getSnapshot().onboarded).toBe(false);

    expect(await pc.store.actions.joinRelay(await code(), "Windows-PC")).toEqual({ kind: "joined", by: "iPhone" });
    // The first sync came within the join: the phone's finished first start is the PC's, with the phone's data.
    expect(pc.store.getSnapshot().onboarded).toBe(true);
    expect(todos(pc)).toEqual(["Vom Telefon"]);
    expect(await relayValue(pc)).toMatchObject({ on: true, consent: { version: 1 } });
    expect(relay(pc)).toMatchObject({ on: true, problem: null, canCreate: true });
    // S and T are in the main process's vault only; the page's own secrets never held them.
    expect(await relayKeychain(main.vault).space()).not.toBeNull();
    expect(await relayKeychain(pc.env.secrets).space()).toBeNull();
    const listed = await phone.store.actions.relayDevices(null);
    expect(listed.kind === "members" && listed.members.map((one) => [one.label, one.self])).toEqual([["iPhone", true], ["Windows-PC", false]]);

    await pc.store.actions.addTodo({ text: "Vom PC" });
    await pc.store.sync();
    await phone.store.sync();
    expect([todos(phone), todos(pc)]).toEqual([["Vom PC", "Vom Telefon"], ["Vom PC", "Vom Telefon"]]);
    for (const url of main.asked) expect(url.startsWith(`${RELAY_ORIGIN}/v1/sync/`)).toBe(true);
  });

  it("two PCs and no iPhone: one sets up through open over its channels, the other joins from the welcome with its code, both ways", async () => {
    const world = await relayWorld();
    const first = await pcStore(world, { onboard: true });
    expect(relay(first.pc)).toMatchObject({ supported: true, canCreate: true });
    expect(await first.pc.store.actions.setUpRelay("Windows-PC")).toEqual({ kind: "ok" });
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
    expect(await relayKeychain(first.main.vault).space()).not.toBeNull();
    await first.pc.store.actions.addTodo({ text: "Vom ersten PC" });
    await first.pc.store.sync();
    const issued = await first.pc.store.actions.issueRelayCode("Windows-PC");
    const second = await pcStore(world);
    expect(await second.pc.store.actions.joinRelay(issued.kind === "code" ? issued.code : "", "Laptop")).toEqual({ kind: "joined", by: "Windows-PC" });
    expect(todos(second.pc)).toEqual(["Vom ersten PC"]);
    await second.pc.store.actions.addTodo({ text: "Vom Laptop" });
    await second.pc.store.sync();
    await first.pc.store.sync();
    expect([todos(first.pc), todos(second.pc)]).toEqual([["Vom Laptop", "Vom ersten PC"], ["Vom Laptop", "Vom ersten PC"]]);
    for (const main of [first.main, second.main]) for (const url of main.asked) expect(url.startsWith(`${RELAY_ORIGIN}/v1/sync/`)).toBe(true);
    // Neither PC has an attestation: the space keeps its limits until an attested device joins.
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
  });

  it("a code that ran out, was replaced or was used fails cleanly: nothing kept on the PC, no device added on the server", async () => {
    const world = await relayWorld();
    const { code } = await phoneOf(world);
    const { main, pc } = await pcStore(world);
    const expired = await code();
    world.clock.advance(10 * 60_000 + 1000);
    expect(await pc.store.actions.joinRelay(expired, "Windows-PC")).toEqual({ kind: "failed", reason: "no-join" });
    const replaced = await code();
    await code();
    expect(await pc.store.actions.joinRelay(replaced, "Windows-PC")).toEqual({ kind: "failed", reason: "no-join" });
    const used = await code();
    const pad = await relayStore(world);
    expect(await pad.store.actions.joinRelay(used, "iPad")).toMatchObject({ kind: "joined" });
    expect(await pc.store.actions.joinRelay(used, "Windows-PC")).toEqual({ kind: "failed", reason: "no-join" });

    expect([...main.vault.entries.keys()].filter((key) => key.startsWith("relay."))).toEqual([]);
    expect([relay(pc).on, pc.store.getSnapshot().onboarded]).toEqual([false, false]);
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toHaveLength(2);
  });

  it("removes a device, leaves as the last one (the server empties) and deletes everything on the server, all from the PC", async () => {
    const world = await relayWorld();
    const { phone, code } = await phoneOf(world);
    const { main, pc } = await pcStore(world, { onboard: true });
    expect(await pc.store.actions.joinRelay(await code(), "Windows-PC")).toMatchObject({ kind: "joined" });
    await pc.store.sync();
    const members = await pc.store.actions.relayDevices(null);
    const phoneSlot = members.kind === "members" ? members.members.find((one) => !one.self)?.slot : undefined;
    expect(await pc.store.actions.removeRelayDevice(phoneSlot ?? "")).toEqual({ kind: "ok" });
    await phone.store.sync();
    expect(relay(phone)).toMatchObject({ on: true, problem: "removed" });
    // The PC alone, its switch off: its device goes on the server, and with it the space and every file.
    expect(await pc.store.actions.turnRelayOff()).toBe("deleted");
    expect([relay(pc).on, await relayKeychain(main.vault).space()]).toEqual([false, null]);
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([]);
    expect(await world.fake.objects()).toEqual([]);

    const again = await phoneOf(world);
    expect(await pc.store.actions.joinRelay(await again.code(), "Windows-PC")).toMatchObject({ kind: "joined" });
    await pc.store.sync();
    expect(await pc.store.actions.deleteRelayOnServer()).toEqual({ kind: "ok" });
    expect([relay(pc).on, await relayKeychain(main.vault).space()]).toEqual([false, null]);
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([]);
    await again.phone.store.sync();
    expect(relay(again.phone)).toMatchObject({ problem: "removed" });
  });

  it("obeys the relay's pauses as the phone does: with uploads paused it still receives; paused, it sends nothing until the pause ends", async () => {
    const world = await relayWorld();
    const { phone, code } = await phoneOf(world);
    const { main, pc } = await pcStore(world, { onboard: true });
    expect(await pc.store.actions.joinRelay(await code(), "Windows-PC")).toMatchObject({ kind: "joined" });
    await pc.store.sync();
    const space = await relayKeychain(main.vault).space();
    const fromPc = () => world.sent.filter((request) => request.headers.authorization === (space ? authorizationOf(space) : ""));
    await phone.store.actions.addTodo({ text: "Vor der Pause" });
    await phone.store.sync();

    await world.brake(2);
    await pc.store.actions.addTodo({ text: "Wartet auf dem PC" });
    await pc.store.sync();
    expect(todos(pc)).toContain("Vor der Pause");
    expect(relay(pc).problem).toBe("writes-paused");
    const puts = fromPc().filter((request) => request.method === "PUT").length;
    await pc.store.sync();
    expect(fromPc().filter((request) => request.method === "PUT")).toHaveLength(puts);

    await world.brake(3);
    await pc.store.sync();
    expect(relay(pc).problem).toBe("paused");
    const sent = fromPc().length;
    await pc.store.sync();
    expect(await pc.store.actions.issueRelayCode("Windows-PC")).toEqual({ kind: "failed", reason: "paused" });
    expect(await pc.store.actions.relayDevices(null)).toEqual({ kind: "failed", reason: "paused" });
    expect(fromPc()).toHaveLength(sent);

    // The next day the brake is off and the pause over: what waited goes up.
    await world.brake(0);
    world.clock.advance(25 * 60 * 60_000);
    await pc.store.sync();
    expect(relay(pc).problem).toBeNull();
    await phone.store.sync();
    expect(todos(phone)).toContain("Wartet auf dem PC");
  });
});
