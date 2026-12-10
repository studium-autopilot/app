/**
 * What the relay's setup steps must never do, on the relay's HTTP-level fake: send anything in demo mode, keep S, T or a join code
 * anywhere but the Keychain (the database, the snapshot, a log), leave a slot on the server that this device can't remove when the
 * Keychain refuses its item, lock a device out when the app ended between keeping its item and switching on, or start a space
 * without App Attest (such a device joins with a code).
 */
import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELAY_DEFAULTS, saveDeviceValue } from "../data/deviceRepo";
import { holdsBytes, holdsSecret, logText, tokenSecrets } from "../services/relay/testing/leaks";
import { closeStores, relayStore, restart } from "../services/relay/testing/relayStores";
import { relayWorld } from "../services/relay/testing/relayWorld";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  await closeStores();
  vi.useRealTimers();
});

describe("the relay's setup steps", () => {
  it("send nothing in demo mode, each answering `demo`", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    expect(await phone.store.actions.setUpRelay("iPhone")).toEqual({ kind: "ok" });
    const issued = await phone.store.actions.issueRelayCode("iPhone");
    const pad = await relayStore(world);
    expect(await pad.store.actions.saveUniLogin("demo", "x")).toBe("demo");
    const demo = { kind: "failed", reason: "demo" };
    expect(await pad.store.actions.joinRelay(issued.kind === "code" ? issued.code : "", "iPad")).toEqual(demo);
    expect(await pad.store.actions.setUpRelay("iPad")).toEqual(demo);
    expect(await pad.store.actions.issueRelayCode("iPad")).toEqual(demo);
    expect(await pad.store.actions.relayDevices(null)).toEqual(demo);
    expect(await pad.store.actions.reconnectRelay("iPad")).toEqual(demo);
    expect(await pad.store.actions.deleteRelayOnServer()).toEqual(demo);
    // The phone in the demo too: its space stays, and nothing goes.
    await phone.store.sync();
    const before = phone.sent().length;
    expect(await phone.store.actions.saveUniLogin("demo", "x")).toBe("demo");
    expect(await phone.store.actions.issueRelayCode("iPhone")).toEqual({ kind: "failed", reason: "demo" });
    expect(await phone.store.actions.removeRelayDevice("any")).toEqual({ kind: "failed", reason: "demo" });
    await phone.store.sync();
    expect([pad.sent(), phone.sent().length]).toEqual([[], before]);
    expect(phone.store.getSnapshot().settings.relay.on).toBe(true);
  });

  it("keep S, T and the code out of the database, the snapshot and every log", async () => {
    const world = await relayWorld();
    const logged: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args));
    const phone = await relayStore(world);
    await phone.store.actions.addTodo({ text: "Echte Aufgabe" });
    await phone.store.actions.setUpRelay("iPhone");
    const issued = await phone.store.actions.issueRelayCode("iPhone");
    const code = issued.kind === "code" ? issued.code : "";
    const pad = await relayStore(world);
    await pad.store.actions.joinRelay(code, "iPad");
    await Promise.all([phone.store.sync(), pad.store.sync()]);
    const second = await phone.store.actions.issueRelayCode("iPhone");
    await phone.store.actions.relayDevices(null);
    const [phoneSpace, padSpace] = [await phone.space(), await pad.space()];
    const snapshots = [JSON.stringify(phone.store.getSnapshot()), JSON.stringify(pad.store.getSnapshot())];
    await closeStores();
    const secrets: (Uint8Array | string)[] = [phoneSpace!.key, ...tokenSecrets(phoneSpace!.token), ...tokenSecrets(padSpace!.token)];
    for (const one of [code, second.kind === "code" ? second.code : ""]) secrets.push(one, one.replace(/ /g, ""));
    for (const env of [phone.env, pad.env]) {
      for (const path of ["app.db", "app.db-wal", "search.db"].map((name) => `${env.root}/${name}`).filter((file) => existsSync(file))) {
        const bytes = new Uint8Array(readFileSync(path));
        for (const secret of secrets) {
          expect(holdsBytes(bytes, typeof secret === "string" ? new TextEncoder().encode(secret) : secret), path).toBe(false);
          expect(holdsSecret(new TextDecoder("latin1").decode(bytes), secret), path).toBe(false);
        }
      }
    }
    const logs = [...snapshots, ...logged, ...phone.env.errors, ...pad.env.errors, ...world.fake.logs].map((value) => logText(value)).join("\n");
    for (const secret of secrets) expect(holdsSecret(logs, secret)).toBe(false);
    // The code went to the server in no form, S in none, T only in the creation and the Authorization header.
    const requests = world.sent.map((request) => `${new URL(request.url).pathname} ${new TextDecoder().decode(request.body)}`).join("\n");
    for (const secret of [phoneSpace!.key, code, code.replace(/ /g, "")]) expect(holdsSecret(requests, secret)).toBe(false);
  });

  it("take a new slot back when the Keychain refuses to keep it: nothing is left on the server or here", async () => {
    const world = await relayWorld();
    const refusing = await relayStore(world, {
      secrets: (inner) => ({ ...inner, set: async (key, value) => (key === "relay.space" ? Promise.reject(new Error("Keychain locked")) : inner.set(key, value)) }),
    });
    expect(await refusing.store.actions.setUpRelay("iPhone")).toEqual({ kind: "failed", reason: "broken" });
    expect(refusing.store.getSnapshot().settings.relay).toMatchObject({ on: false, devices: null });
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toEqual([]);
    const phone = await relayStore(world);
    await phone.store.actions.setUpRelay("iPhone");
    const issued = await phone.store.actions.issueRelayCode("iPhone");
    expect(await refusing.store.actions.joinRelay(issued.kind === "code" ? issued.code : "", "iPad")).toEqual({ kind: "failed", reason: "broken" });
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toHaveLength(1);
  });

  it("take an item kept while the switch stayed off (the app ended between the two) as stale: set up and join work again", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    const issued = await phone.store.actions.setUpRelay("iPhone").then(() => phone.store.actions.issueRelayCode("iPhone"));
    let pad = await relayStore(world);
    expect(await pad.store.actions.joinRelay(issued.kind === "code" ? issued.code : "", "iPad")).toMatchObject({ kind: "joined" });
    const left = await pad.space();
    // The Keychain kept the item, the device value didn't take the switch: the sheet shows the consent again.
    pad = await restart(world, pad, (db) => saveDeviceValue(db, "relay", RELAY_DEFAULTS));
    expect([pad.store.getSnapshot().settings.relay.on, (await pad.space())?.slot]).toEqual([false, left?.slot]);
    const again = await phone.store.actions.issueRelayCode("iPhone");
    expect(await pad.store.actions.joinRelay(again.kind === "code" ? again.code : "", "iPad")).toMatchObject({ kind: "joined", by: "iPhone" });
    expect([pad.store.getSnapshot().settings.relay.on, (await pad.space())?.slot === left?.slot]).toEqual([true, false]);
    // The slot it left behind goes on the server at the next foreground.
    world.clock.advance(2 * 60_000);
    await pad.store.foreground();
    await vi.waitFor(async () => expect(await world.fake.rows("SELECT slot FROM relay_device WHERE slot = ?1", left?.slot ?? "")).toEqual([]));
    // The same on the device that sets up: a new space, switched on, not a silent "ok" that changes nothing.
    pad = await restart(world, pad, (db) => saveDeviceValue(db, "relay", RELAY_DEFAULTS));
    expect(await pad.store.actions.setUpRelay("iPad")).toEqual({ kind: "ok" });
    expect(pad.store.getSnapshot().settings.relay).toMatchObject({ on: true, devices: 1 });
  });

  it("send nothing while the relay paused every request: a code, the list, Entfernen and deleting answer `paused`", async () => {
    const world = await relayWorld();
    const phone = await relayStore(world);
    await phone.store.actions.setUpRelay("iPhone");
    await world.brake(3);
    await phone.store.sync();
    expect(phone.store.getSnapshot().settings.relay.problem).toBe("paused");
    const before = phone.sent().length;
    const paused = { kind: "failed", reason: "paused" };
    expect(await phone.store.actions.issueRelayCode("iPhone")).toEqual(paused);
    expect(await phone.store.actions.relayDevices(null)).toEqual(paused);
    expect(await phone.store.actions.removeRelayDevice((await phone.space())?.slot ?? "")).toEqual(paused);
    expect(await phone.store.actions.deleteRelayOnServer()).toEqual(paused);
    expect(phone.sent().slice(before)).toEqual([]);
  });

  it("start a space only through a gate: App Attest, or open where it isn't supported; a code joins any device", async () => {
    const world = await relayWorld();
    const mac = await relayStore(world, { attest: { supported: () => false, attest: async () => ({ kind: "unsupported" }) } });
    expect(mac.store.getSnapshot().settings.relay).toMatchObject({ supported: true, canCreate: true });
    expect(await mac.store.actions.setUpRelay("Mac")).toEqual({ kind: "ok" });
    expect(mac.sent().slice(0, 2)).toEqual(["POST /v1/sync/challenge", "POST /v1/sync/space"]);
    expect(await world.fake.rows("SELECT class FROM relay_space")).toEqual([{ class: "open" }]);
    const phone = await relayStore(world);
    await phone.store.actions.setUpRelay("iPhone");
    const issued = await phone.store.actions.issueRelayCode("iPhone");
    const pc = await relayStore(world, { attest: { supported: () => false, attest: async () => ({ kind: "unsupported" }) } });
    expect(await pc.store.actions.joinRelay(issued.kind === "code" ? issued.code : "", "Mac")).toEqual({ kind: "joined", by: "iPhone" });
    // Apple's server not answering is its own reason, and leaves nothing behind.
    const flaky = await relayStore(world, { attest: { supported: () => true, attest: async () => ({ kind: "unavailable" }) } });
    expect(await flaky.store.actions.setUpRelay("iPhone")).toEqual({ kind: "failed", reason: "attest" });
    expect(flaky.store.getSnapshot().settings.relay.on).toBe(false);
  });
});
