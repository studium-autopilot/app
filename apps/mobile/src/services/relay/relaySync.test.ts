/**
 * The student's devices syncing through the relay backend on the relay's HTTP-level fake (the server itself, held to the Worker
 * by the contract test): two devices with edits, a deletion and ratings, offline ones too, and a third, new, that gets it all;
 * own versions and the 304; a 409 `busy`; and iCloud beside the relay, where rows bridge and the device on both carries ratings.
 */
import { afterEach, describe, expect, it } from "vitest";
import { deriveSpaceKeys, pathIdOf, authorizationOf } from "@studium-autopilot/relay";
import { heldBody, putFile, sealedBytes } from "@studium-autopilot/relay/testing";
import { addDeck, addNote } from "../cardActions";
import { rateCard, undoRating } from "../learningLog";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "../sync/memoryCloud";
import { runSync, setSync } from "../sync/runSync";
import { relayKeychain } from "./keychain";
import { closeDevices, heldData, relayDevice } from "./testing/relayDevices";
import { relayPlatformForTests, relayWorld } from "./testing/relayWorld";

const MIN = 60_000;

afterEach(closeDevices);

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const cardIds = (rt: Runtime) => rt.learning.notes.map((note) => note.id);

describe("devices of one student on the relay", () => {
  it("end the same after edits on both, offline ones, a deletion, ratings and an undo; a third, new, gets all of it", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    await study.addTodo(phone.rt, { text: "Übungsblatt 3 abgeben" });
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    for (const front of ["BIP", "Inflation"])
      await addNote(phone.rt, deck, { kind: "basic", front, back: `${front}?` });
    const [bip, inflation] = cardIds(phone.rt) as [string, string];
    await rateCard(phone.rt, bip, 3, 4000);
    const undone = await rateCard(phone.rt, inflation, 1, 4000);
    await undoRating(phone.rt, undone.eventId, inflation);
    await phone.sync();

    const pad = await relayDevice(world, 23);
    await pad.sync();
    expect(await heldData(pad)).toEqual(await heldData(phone));

    // The phone ticks its to-do; later, offline on the iPad, it is deleted (the deletion wins), and both add and rate.
    const phoneTodo = phone.rt.user.todos[0]!.id;
    await study.setTodoDone(phone.rt, phoneTodo, true);
    world.clock.advance(MIN);
    pad.online = false;
    await study.addTodo(pad.rt, { text: "Bibliothek" });
    await study.deleteTodo(pad.rt, phoneTodo);
    await rateCard(pad.rt, bip, 4, 3000);
    expect(await pad.sync()).toEqual({ kind: "unavailable" });
    expect(pad.rt.device.relay.problem).toBe("offline");
    await study.addTodo(phone.rt, { text: "Klausur anmelden" });
    await rateCard(phone.rt, inflation, 3, 2000);
    await phone.sync();

    pad.online = true;
    await pad.sync();
    await phone.sync();
    expect(await heldData(pad)).toEqual(await heldData(phone));
    expect(todos(phone.rt)).toEqual(["Bibliothek", "Klausur anmelden"]);
    expect([phone.rt.device.relay.problem, pad.rt.device.relay.problem, pad.rt.device.relay.lastSyncAt]).toEqual([
      null,
      null,
      world.clock.now(),
    ]);
    const events = (await heldData(phone)).events;
    expect([events.length, events.filter((event) => event.kind === "undo").length]).toEqual([5, 1]);

    world.clock.advance(MIN);
    const mac = await relayDevice(world, 37);
    await mac.sync();
    expect(await heldData(mac)).toEqual(await heldData(phone));
  });

  it("after its own upload, downloads none of its own files, and its listing is a 304 while nothing else changed", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    await study.addTodo(phone.rt, { text: "Übungsblatt 3 abgeben" });
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "PUT /v1/sync/files/:id"]);
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files"]);
    expect([world.sent.at(-1)?.headers["if-none-match"], phone.rt.device.relay.lastSyncAt]).toEqual([
      `"${phone.rt.device.relay.listed?.seq}"`,
      world.clock.now(),
    ]);
    // Another device's file comes with a full listing, and only it is read; merging its rows writes nothing of this device's.
    const pad = await relayDevice(world, 23);
    await study.addTodo(pad.rt, { text: "Bibliothek" });
    await pad.sync();
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id"]);
    expect(todos(phone.rt)).toEqual(["Bibliothek", "Übungsblatt 3 abgeben"]);
  });

  it("leaves a write the relay answers 409 `busy` (another upload of the same file runs) for the next sync, which writes it", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    await study.addTodo(phone.rt, { text: "Übungsblatt 3 abgeben" });
    // A second device with this id uploads the same file meanwhile; its upload is held open.
    const keys = await deriveSpaceKeys(relayPlatformForTests, world.key);
    const space = await relayKeychain(phone.rt.deps.secrets).space();
    const path =
      keys.kind === "ok"
        ? await pathIdOf(relayPlatformForTests, keys.keys, phone.rt.device.deviceId, "state.json")
        : null;
    if (!space || path?.kind !== "ok") throw new Error("set-up");
    const bytes = sealedBytes(1);
    const held = heldBody(bytes, 100);
    const other = putFile(
      world.fake.fetch,
      world.fake.origin,
      { ...space, authorization: authorizationOf(space) },
      path.pathId,
      held.stream,
      bytes.length,
    );
    for (let tries = 0; tries < 100; tries++) {
      const [row] = await world.fake.rows<{ pending_seq: number | null }>(
        "SELECT pending_seq FROM relay_file WHERE path = ?1",
        path.pathId,
      );
      if (row?.pending_seq) break;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "PUT /v1/sync/files/:id"]);
    expect([phone.rt.device.relay.wroteState, phone.rt.device.relay.lastSyncAt, phone.rt.device.relay.problem]).toEqual(
      [null, null, null],
    );
    held.fail();
    await other.catch(() => undefined);
    await world.fake.settled();
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "PUT /v1/sync/files/:id"]);
    expect(phone.rt.device.relay.lastSyncAt).toBe(world.clock.now());
    const pad = await relayDevice(world, 23);
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Übungsblatt 3 abgeben"]);
  });
});

describe("iCloud and the relay on one device", () => {
  it("bridge rows and ratings between the devices on either: the device on both carries each one's month files to the other backend", async () => {
    const world = await relayWorld();
    const icloud = memoryCloud("icloud-1");
    const mac = await relayDevice(world, 37);
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23, false);
    await setSync(pad.rt, "relay", { on: false });
    const both = async () => {
      await runSync(phone.rt, icloud.backend());
      await phone.sync();
      await runSync(phone.rt, icloud.backend());
    };

    await study.addTodo(pad.rt, { text: "Vom iPad, nur über iCloud" });
    const deck = await addDeck(pad.rt, { title: "Makro", moduleCode: null });
    await addNote(pad.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await rateCard(pad.rt, cardIds(pad.rt)[0]!, 3, 4000);
    await runSync(pad.rt, icloud.backend());
    await both();
    await mac.sync();
    expect(todos(mac.rt)).toEqual(["Vom iPad, nur über iCloud"]);
    expect(cardIds(mac.rt)).toEqual(cardIds(pad.rt));
    expect((await heldData(mac)).events).toEqual((await heldData(pad)).events);
    expect((await heldData(mac)).events).toHaveLength(1);

    await study.addTodo(mac.rt, { text: "Vom Mac, nur über den Server" });
    await rateCard(mac.rt, cardIds(mac.rt)[0]!, 4, 2000);
    await mac.sync();
    await both();
    await runSync(pad.rt, icloud.backend());
    expect(todos(pad.rt)).toEqual(["Vom Mac, nur über den Server", "Vom iPad, nur über iCloud"]);
    expect((await heldData(pad)).events).toHaveLength(2);
    expect((await heldData(phone)).events).toEqual((await heldData(pad)).events);
    await mac.sync();
    expect((await heldData(mac)).events).toEqual((await heldData(pad)).events);
    // Each folder's month once per backend: the iPad's on the relay, the Mac's in iCloud, as a copy in its own device's folder.
    const macMonths = [...icloud.files.keys()].filter(
      (path) => path.startsWith(`${mac.rt.device.deviceId}/`) && path.endsWith(".jsonl"),
    );
    expect(macMonths.map((path) => path.split("/")[1]!.replace(/\d{4}-\d{2}/, "YYYY-MM"))).toEqual([
      "carried-YYYY-MM.jsonl",
    ]);
    expect(phone.rt.device.sync.account).toBe("icloud-1");
    expect(phone.rt.device.relay.account).toBe(mac.rt.device.relay.account);
  });
});
