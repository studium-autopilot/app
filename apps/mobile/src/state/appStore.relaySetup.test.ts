/**
 * The relay's setup steps as the screens call them, on the relay's HTTP-level fake: nothing goes before the student set it up,
 * setup through App Attest, a code and a join that name each other, the device list, Entfernen, the switch off (the last device's
 * deletes everything), "Alle Geräte trennen und neu verbinden" and "Vom Server löschen". Demo mode and the leak search:
 * `appStore.relaySetupGuards.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { relayKeychain } from "../services/relay/keychain";
import { closeStores, relayStore, type RelayStore } from "../services/relay/testing/relayStores";
import { relayWorld, type RelayWorld } from "../services/relay/testing/relayWorld";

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

/** A phone with the relay set up and a pad joined with its code. */
async function pair(world: RelayWorld): Promise<[RelayStore, RelayStore]> {
  const phone = await relayStore(world);
  expect(await phone.store.actions.relay.setUpRelay("iPhone")).toEqual({ kind: "ok" });
  const issued = await phone.store.actions.relay.issueRelayCode("iPhone");
  if (issued.kind !== "code") throw new Error(issued.reason);
  const pad = await relayStore(world);
  expect(await pad.store.actions.relay.joinRelay(issued.code.toLowerCase(), "iPad")).toEqual({
    kind: "joined",
    by: "iPhone",
  });
  await Promise.all([phone.store.sync(), pad.store.sync()]);
  return [phone, pad];
}

describe("the relay's setup on a device", () => {
  it("sends nothing before the student sets it up, whatever the app does meanwhile", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    await phone.store.actions.study.addTodo({ text: "Nur hier" });
    await phone.store.foreground();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    await phone.store.background();
    await phone.store.sync();
    expect(world.sent).toEqual([]);
    expect(relay(phone)).toMatchObject({ supported: true, on: false, canCreate: true, devices: null, problem: null });
  });

  it("sets up through App Attest, gives a code, and a new device joins: each names the other, and the data meets", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    await phone.store.actions.study.addTodo({ text: "Vom Telefon" });
    expect(await phone.store.actions.relay.setUpRelay("iPhone")).toEqual({ kind: "ok" });
    await phone.store.sync();
    expect(phone.sent().slice(0, 3)).toEqual(["POST /v1/sync/challenge", "POST /v1/sync/space", "PUT /v1/sync/label"]);
    // Its space is App Attest's, not `open`: its row keeps the 7 days of a lone space.
    expect(relay(phone)).toMatchObject({ on: true, devices: 1, open: false, problem: null });
    expect(phone.store.getSnapshot().settings.relay.lastSyncAt).toBe(world.clock.now());
    const issued = await phone.store.actions.relay.issueRelayCode("iPhone");
    expect(issued).toMatchObject({ kind: "code", expiresAt: world.clock.now() + 10 * 60_000 });
    const pad = await relayStore(world);
    await pad.store.actions.study.addTodo({ text: "Vom iPad" });
    expect(await pad.store.actions.relay.joinRelay(issued.kind === "code" ? issued.code : "", "iPad")).toEqual({
      kind: "joined",
      by: "iPhone",
    });
    await pad.store.sync();
    await phone.store.sync();
    expect([todos(phone), todos(pad)]).toEqual([
      ["Vom Telefon", "Vom iPad"],
      ["Vom Telefon", "Vom iPad"],
    ]);
    const listed = await phone.store.actions.relay.relayDevices(null);
    expect(listed.kind === "members" && listed.members.map((one) => [one.label, one.self])).toEqual([
      ["iPhone", true],
      ["iPad", false],
    ]);
    expect([relay(phone).devices, relay(pad).devices]).toEqual([2, 2]);
    // Asked again with its number while nothing changed: one 304.
    expect(await phone.store.actions.relay.relayDevices(listed.kind === "members" ? listed.seq : null)).toEqual({
      kind: "unchanged",
    });
    // Pad and phone hold the same S, each its own slot and token.
    const [a, b] = [await phone.space(), await pad.space()];
    expect([
      a?.space === b?.space,
      a?.slot === b?.slot,
      a?.token === b?.token,
      a?.key.join() === b?.key.join(),
    ]).toEqual([true, false, false, true]);
  });

  it("Entfernen: the other device is told at its next sync and sends nothing more", async () => {
    const world = await relayWorld();
    const [phone, pad] = await pair(world);
    const padSlot = (await pad.space())?.slot ?? "";
    expect(await phone.store.actions.relay.removeRelayDevice(padSlot)).toEqual({ kind: "ok" });
    expect(relay(phone).devices).toBe(1);
    await pad.store.sync();
    expect(relay(pad)).toMatchObject({ on: true, problem: "removed" });
    const before = pad.sent().length;
    await pad.store.sync();
    expect(await pad.store.actions.relay.issueRelayCode("iPad")).toEqual({ kind: "failed", reason: "removed" });
    expect(pad.sent().length).toBe(before);
  });

  it("the switch off: one of two leaves alone; the last one deletes everything on the server", async () => {
    const world = await relayWorld();
    const [phone, pad] = await pair(world);
    expect(await pad.store.actions.relay.turnRelayOff()).toBe("deleted");
    expect([relay(pad).on, relay(pad).devices, await pad.space()]).toEqual([false, null, null]);
    await phone.store.sync();
    expect(relay(phone)).toMatchObject({ on: true, problem: null, devices: 1 });
    expect(await phone.store.actions.relay.turnRelayOff()).toBe("deleted");
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([]);
    expect(await world.fake.objects()).toEqual([]);
  });

  it("the switch off while offline: S goes at once, the deletion waits and goes at the next foreground", async () => {
    const world = await relayWorld();
    const [phone] = await pair(world);
    phone.online = false;
    expect(await phone.store.actions.relay.turnRelayOff()).toBe("waiting");
    expect([await phone.space(), relay(phone).on]).toEqual([null, false]);
    phone.online = true;
    world.clock.advance(2 * 60_000);
    await phone.store.foreground();
    await vi.waitFor(async () => expect(await relayKeychain(phone.env.secrets).pendingDeletions()).toEqual([]));
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toHaveLength(1);
  });

  it("Alle Geräte trennen und neu verbinden: a new space with a new S; the others are out until they join again", async () => {
    const world = await relayWorld();
    const [phone, pad] = await pair(world);
    const old = await phone.space();
    expect(await phone.store.actions.relay.reconnectRelay("iPhone")).toEqual({ kind: "ok" });
    await phone.store.sync();
    const now = await phone.space();
    expect([
      now?.space === old?.space,
      now?.key.join() === old?.key.join(),
      relay(phone).devices,
      relay(phone).problem,
    ]).toEqual([false, false, 1, null]);
    await pad.store.sync();
    expect(relay(pad).problem).toBe("removed");
    const issued = await phone.store.actions.relay.issueRelayCode("iPhone");
    expect(await pad.store.actions.relay.joinRelay(issued.kind === "code" ? issued.code : "", "iPad")).toEqual({
      kind: "joined",
      by: "iPhone",
    });
    expect((await pad.space())?.space).toBe(now?.space);
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([{ id: now?.space }]);
  });

  it("Vom Server löschen: every file and device goes; this one is off, the others are told", async () => {
    const world = await relayWorld();
    const [phone, pad] = await pair(world);
    // Offline nothing changes: the student can try again.
    pad.online = false;
    expect(await pad.store.actions.relay.deleteRelayOnServer()).toEqual({ kind: "failed", reason: "offline" });
    expect([relay(pad).on, (await pad.space()) !== null]).toEqual([true, true]);
    pad.online = true;
    expect(await pad.store.actions.relay.deleteRelayOnServer()).toEqual({ kind: "ok" });
    expect([relay(pad).on, await pad.space()]).toEqual([false, null]);
    expect([await world.fake.rows("SELECT id FROM relay_space"), await world.fake.objects()]).toEqual([[], []]);
    await phone.store.sync();
    expect(relay(phone)).toMatchObject({ on: true, problem: "removed", devices: 2 });
    // Told it is gone, the phone deletes it here without asking the server again.
    phone.online = false;
    expect(await phone.store.actions.relay.deleteRelayOnServer()).toEqual({ kind: "ok" });
    expect([relay(phone).on, await phone.space()]).toEqual([false, null]);
  });

  it("the day's codes used up refuses only a new code: the device still syncs", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    await phone.store.actions.relay.setUpRelay("iPhone");
    for (let i = 0; i < 20; i++) expect((await phone.store.actions.relay.issueRelayCode("iPhone")).kind).toBe("code");
    expect(await phone.store.actions.relay.issueRelayCode("iPhone")).toEqual({ kind: "failed", reason: "joins-today" });
    await phone.store.actions.study.addTodo({ text: "Nach dem letzten Code" });
    const before = phone.sent().length;
    await phone.store.sync();
    expect([phone.sent().slice(before), relay(phone).problem]).toEqual([
      ["GET /v1/sync/files", "PUT /v1/sync/files/:id"],
      null,
    ]);
    expect((await phone.store.actions.relay.relayDevices(null)).kind).toBe("members");
  });

  it("a lone space the server ended after 7 days: removed with one device, which Einstellungen tells as `expired`", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    await phone.store.actions.relay.setUpRelay("iPhone");
    await phone.store.sync();
    world.clock.advance(8 * 86_400_000);
    await world.fake.cron(true);
    await phone.store.foreground();
    await phone.store.sync();
    expect(relay(phone)).toMatchObject({ on: true, problem: "removed", devices: 1 });
    expect(await phone.store.actions.relay.setUpRelay("iPhone")).toEqual({ kind: "ok" });
    await phone.store.sync();
    expect(relay(phone)).toMatchObject({ on: true, problem: null, devices: 1 });
  });

  it("refuses setup steps in demo mode and rolls back if the Keychain refuses to store the slot", async () => {
    const world = await relayWorld();
    const pad = await relayStore(world);
    expect(await pad.store.actions.account.saveUniLogin("demo", "x")).toBe("demo");
    const demo = { kind: "failed", reason: "demo" };
    expect(await pad.store.actions.relay.setUpRelay("iPad")).toEqual(demo);
    expect(await pad.store.actions.relay.joinRelay("CODE", "iPad")).toEqual(demo);
    expect(await pad.store.actions.relay.deleteRelayOnServer()).toEqual(demo);
    expect(pad.sent()).toEqual([]);

    const refusing = await relayStore(world, {
      secrets: (inner) => ({
        ...inner,
        set: async (k, v) => (k === "relay.space" ? Promise.reject(new Error("Keychain locked")) : inner.set(k, v)),
      }),
    });
    expect(await refusing.store.actions.relay.setUpRelay("iPhone")).toEqual({ kind: "failed", reason: "broken" });
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toEqual([]);
  });

  it("starts a space only through a gate (App Attest or open where unsupported) and joins by code", async () => {
    const world = await relayWorld();
    const mac = await relayStore(world, {
      attest: { supported: () => false, attest: async () => ({ kind: "unsupported" }) },
    });
    expect(await mac.store.actions.relay.setUpRelay("Mac")).toEqual({ kind: "ok" });
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
    const flaky = await relayStore(world, {
      attest: { supported: () => true, attest: async () => ({ kind: "unavailable" }) },
    });
    expect(await flaky.store.actions.relay.setUpRelay("iPhone")).toEqual({ kind: "failed", reason: "attest" });
    expect(relay(flaky).on).toBe(false);
  });
});
